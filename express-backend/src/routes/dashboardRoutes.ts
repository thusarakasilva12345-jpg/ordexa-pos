import express, { Request, Response } from 'express';
import { getDatabase } from '../config/database';
import { successResponse, errorResponse } from '../utils/response';
import { authenticate } from '../middleware/auth';
import { getSriLankanDateString, getSriLankanTime } from '../utils/timezone';

const router = express.Router();
router.use(authenticate);

// GET /api/dashboard/stats
router.get('/stats', async (req: Request, res: Response) => {
  const user = req.user!;
  const db = getDatabase();
  const client = await db.connect();

  try {
    const date = req.query.date as string;
    const targetDate = date || getSriLankanDateString();

    // ==========================================
    // SALES CALCULATION (Time-based - for that day)
    // ==========================================
    const salesResult = await client.query(
      `SELECT COALESCE(SUM(amount), 0) as total
       FROM transactions
       WHERE tenant_id = $1 AND type = 'Selling'
       AND date_time::date = $2::date`,
      [user.tenant_id, targetDate]
    );

    // Yesterday's sales for comparison (using Sri Lankan timezone)
    const yesterday = getSriLankanTime();
    yesterday.setDate(yesterday.getDate() - 1);
    const year = yesterday.getFullYear();
    const month = String(yesterday.getMonth() + 1).padStart(2, '0');
    const day = String(yesterday.getDate()).padStart(2, '0');
    const yesterdayStr = `${year}-${month}-${day}`;

    const yesterdaySalesResult = await client.query(
      `SELECT COALESCE(SUM(amount), 0) as total
       FROM transactions
       WHERE tenant_id = $1 AND type = 'Selling'
       AND date_time::date = $2::date`,
      [user.tenant_id, yesterdayStr]
    );

    // ==========================================
    // EXPENSES CALCULATION (Time-based - for that day)
    // ==========================================

    // 1. Buying expenses (ONLY immediate payments)
    const buyingExpensesResult = await client.query(
      `SELECT COALESCE(SUM(amount), 0) as total
       FROM transactions
       WHERE tenant_id = $1 AND type = 'Buying'
       AND payment_method IN ('Cash', 'Card', 'QR', 'Bank Transfer')
       AND date_time::date = $2::date`,
      [user.tenant_id, targetDate]
    );

    // 2. Regular expenses (Only Paid expenses on that day)
    const regularExpensesResult = await client.query(
      `SELECT COALESCE(SUM(amount), 0) as total
       FROM expenses
       WHERE tenant_id = $1 AND status = 'Paid'
       AND expense_date::date = $2::date`,
      [user.tenant_id, targetDate]
    );

    // 3. Cheques cleared/paid on that day
    const paidChequesResult = await client.query(
      `SELECT COALESCE(SUM(amount), 0) as total
       FROM cheques
       WHERE tenant_id = $1 AND type = 'Issued'
       AND status = 'Cleared'
       AND cleared_date IS NOT NULL
       AND cleared_date::date = $2::date`,
      [user.tenant_id, targetDate]
    );

    // 4. Credit purchase payments made on that day
    const paidCreditsResult = await client.query(
      `SELECT COALESCE(SUM(
        CASE 
          WHEN cp.status = 'FullyPaid' AND cp.updated_at::date = $2::date THEN cp.amount
          WHEN cp.status = 'PartialPaid' AND cp.updated_at::date = $2::date THEN cp.paid_amount
          ELSE 0
        END
      ), 0) as total
       FROM credit_purchases cp
       JOIN transactions t ON cp.transaction_id = t.id
       WHERE t.tenant_id = $1 AND cp.updated_at::date = $2::date
       AND cp.status IN ('PartialPaid', 'FullyPaid')`,
      [user.tenant_id, targetDate]
    );

    // Total expenses for the day
    const totalExpenses =
      parseFloat(buyingExpensesResult.rows[0].total) +
      parseFloat(regularExpensesResult.rows[0].total) +
      parseFloat(paidChequesResult.rows[0].total) +
      parseFloat(paidCreditsResult.rows[0].total);

    // ==========================================
    // TRANSACTION & CUSTOMER COUNTS (Time-based)
    // ==========================================

    const txnCountResult = await client.query(
      `SELECT COUNT(*) as count
       FROM transactions
       WHERE tenant_id = $1 AND type = 'Selling'
       AND date_time::date = $2::date`,
      [user.tenant_id, targetDate]
    );

    const buyingCountResult = await client.query(
      `SELECT COUNT(*) as count, COALESCE(SUM(amount), 0) as total
       FROM transactions
       WHERE tenant_id = $1 AND type = 'Buying'
       AND date_time::date = $2::date`,
      [user.tenant_id, targetDate]
    );

    const customersResult = await client.query(
      `SELECT COUNT(DISTINCT customer_name) as count
       FROM transactions
       WHERE tenant_id = $1 AND type = 'Selling'
       AND customer_name IS NOT NULL
       AND customer_name != ''
       AND date_time::date = $2::date`,
      [user.tenant_id, targetDate]
    );

    // ==========================================
    // PAYMENT MIX (Selling transactions by payment method)
    // ==========================================

    const paymentMixResult = await client.query(
      `SELECT payment_method, COALESCE(SUM(amount), 0) as total
       FROM transactions
       WHERE tenant_id = $1 AND type = 'Selling'
       AND date_time::date = $2::date
       GROUP BY payment_method`,
      [user.tenant_id, targetDate]
    );

    const paymentMix: Record<string, number> = {};
    paymentMixResult.rows.forEach(row => {
      paymentMix[row.payment_method || 'Unknown'] = parseFloat(row.total);
    });

    // ==========================================
    // CATEGORY SALES (Top 6 categories)
    // ==========================================

    const categorySalesResult = await client.query(
      `SELECT c.name as category, COALESCE(SUM(ti.line_total), 0) as amount
       FROM transaction_items ti
       JOIN items i ON ti.item_id = i.item_id
       JOIN categories c ON i.category_id = c.id
       JOIN transactions t ON ti.transaction_id = t.id
       WHERE t.tenant_id = $1 AND t.type = 'Selling'
       AND t.date_time::date = $2::date
       GROUP BY c.name
       ORDER BY amount DESC
       LIMIT 6`,
      [user.tenant_id, targetDate]
    );

    const categorySales = categorySalesResult.rows.map(row => ({
      category: row.category,
      amount: parseFloat(row.amount)
    }));

    // ==========================================
    // LIABILITIES (NOT time-based - current total unpaid debts)
    // ==========================================

    // 1. Payable Cheques (Issued to suppliers - pending)
    const payableChequesResult = await client.query(
      `SELECT COALESCE(SUM(amount), 0) as total, COUNT(*) as count
       FROM cheques
       WHERE tenant_id = $1 AND type = 'Issued'
       AND status = 'Pending'`,
      [user.tenant_id]
    );

    // 2. Receivable Cheques (Received from customers - pending)
    const receivableChequesResult = await client.query(
      `SELECT COALESCE(SUM(amount), 0) as total, COUNT(*) as count
       FROM cheques
       WHERE tenant_id = $1 AND type = 'Received'
       AND status = 'Pending'`,
      [user.tenant_id]
    );

    // 3. Payable Credits (Credit Purchases - unpaid balance)
    const payableCreditsResult = await client.query(
      `SELECT COALESCE(SUM(cp.amount - cp.paid_amount), 0) as total, COUNT(*) as count
       FROM credit_purchases cp
       JOIN transactions t ON cp.transaction_id = t.id
       WHERE t.tenant_id = $1 AND cp.status IN ('Pending', 'PartialPaid', 'Overdue')
       AND (cp.amount - cp.paid_amount) > 0`,
      [user.tenant_id]
    );

    // 4. Receivable Credits (Credit Sales - unpaid from customers)
    const receivableCreditsResult = await client.query(
      `SELECT 
        COALESCE(SUM(t.amount), 0) as total,
        COUNT(*) as count
       FROM transactions t
       WHERE t.tenant_id = $1 AND t.type = 'Selling'
       AND t.payment_method = 'Credit'
       AND NOT EXISTS (
         SELECT 1 FROM credit_purchases cp
         WHERE cp.transaction_id = t.id
         AND cp.status = 'FullyPaid'
       )`,
      [user.tenant_id]
    );

    const totalPayables =
      parseFloat(payableChequesResult.rows[0].total) +
      parseFloat(payableCreditsResult.rows[0].total);

    const totalReceivables =
      parseFloat(receivableChequesResult.rows[0].total) +
      parseFloat(receivableCreditsResult.rows[0].total);

    const dashboardData = {
      date: targetDate,
      sales: {
        today: parseFloat(salesResult.rows[0].total),
        yesterday: parseFloat(yesterdaySalesResult.rows[0].total),
        by_payment: paymentMix,
        by_category: categorySales
      },
      expenses: {
        today: totalExpenses,
        buying: parseFloat(buyingExpensesResult.rows[0].total),
        regular: parseFloat(regularExpensesResult.rows[0].total),
        paidCheques: parseFloat(paidChequesResult.rows[0].total),
        paidCredits: parseFloat(paidCreditsResult.rows[0].total)
      },
      transactions: {
        count: parseInt(txnCountResult.rows[0].count)
      },
      purchases: {
        count: parseInt(buyingCountResult.rows[0].count),
        today: parseFloat(buyingCountResult.rows[0].total)
      },
      customers: {
        unique: parseInt(customersResult.rows[0].count)
      },
      liabilities: {
        total: totalPayables,
        payableCheques: {
          amount: parseFloat(payableChequesResult.rows[0].total),
          count: parseInt(payableChequesResult.rows[0].count)
        },
        payableCredits: {
          amount: parseFloat(payableCreditsResult.rows[0].total),
          count: parseInt(payableCreditsResult.rows[0].count)
        },
        receivableCheques: {
          amount: parseFloat(receivableChequesResult.rows[0].total),
          count: parseInt(receivableChequesResult.rows[0].count)
        },
        receivableCredits: {
          amount: parseFloat(receivableCreditsResult.rows[0].total),
          count: parseInt(receivableCreditsResult.rows[0].count)
        }
      }
    };

    return successResponse(res, dashboardData);

  } catch (error: any) {
    console.error('Error fetching dashboard stats:', error);
    return errorResponse(res, 'Failed to fetch dashboard statistics', 500, error.message);
  } finally {
    client.release();
  }
});

// GET /api/dashboard/hourly-trend
router.get('/hourly-trend', async (req: Request, res: Response) => {
  const user = req.user!;
  const db = getDatabase();
  const client = await db.connect();

  try {
    const date = req.query.date as string;
    const targetDate = date || getSriLankanDateString();

    // Get hourly sales aggregated by hour
    const hourlyTrendResult = await client.query(
      `SELECT 
        EXTRACT(HOUR FROM date_time) as hour,
        COALESCE(SUM(amount), 0) as sales
       FROM transactions
       WHERE tenant_id = $1 AND type = 'Selling'
       AND date_time::date = $2::date
       GROUP BY EXTRACT(HOUR FROM date_time)
       ORDER BY hour`,
      [user.tenant_id, targetDate]
    );

    // Create array for all 24 hours with zero sales as default
    const hourlyData: Array<{ date: string; sales: number }> = [];

    // Map database results to hour slots
    const salesByHour: Record<number, number> = {};
    hourlyTrendResult.rows.forEach(row => {
      salesByHour[parseInt(row.hour)] = parseFloat(row.sales);
    });

    // Generate hourly slots for all 24 hours
    for (let hour = 0; hour < 24; hour++) {
      const hourLabel = hour === 0 ? '12 AM' :
        hour === 12 ? '12 PM' :
          hour > 12 ? `${hour - 12} PM` :
            `${hour} AM`;
      hourlyData.push({
        date: hourLabel,
        sales: salesByHour[hour] || 0
      });
    }

    return successResponse(res, hourlyData);

  } catch (error: any) {
    console.error('Error fetching hourly trend:', error);
    return errorResponse(res, 'Failed to fetch hourly trend', 500, error.message);
  } finally {
    client.release();
  }
});

// GET /api/dashboard/batch - Get all dashboard data in a single request
router.get('/batch', async (req: Request, res: Response) => {
  const user = req.user!;
  const db = getDatabase();
  const client = await db.connect();

  try {
    const date = req.query.date as string;
    const targetDate = date || getSriLankanDateString();

    console.log('📦 Batch API called for date:', targetDate, 'tenant:', user.tenant_id);

    // Calculate yesterday's date
    const yesterday = new Date(targetDate);
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = yesterday.toISOString().split('T')[0];

    // ==========================================
    // Dashboard Stats Query
    // ==========================================
    const statsQuery = `
        WITH today_sales AS (
          SELECT COALESCE(SUM(amount), 0) as total
          FROM transactions
          WHERE tenant_id = $3 AND type = 'Selling' AND date_time::date = $1::date
        ),
        yesterday_sales AS (
          SELECT COALESCE(SUM(amount), 0) as total
          FROM transactions
          WHERE tenant_id = $3 AND type = 'Selling' AND date_time::date = $2::date
        ),
        today_expenses AS (
          SELECT COALESCE(SUM(amount), 0) as total
          FROM (
            -- Buying expenses (immediate payments)
            SELECT amount FROM transactions
            WHERE tenant_id = $3 AND type = 'Buying' AND payment_method IN ('Cash', 'Card', 'QR', 'Bank Transfer')
            AND date_time::date = $1::date
            UNION ALL
            -- Regular expenses
            SELECT amount FROM expenses
            WHERE tenant_id = $3 AND status = 'Paid' AND expense_date::date = $1::date
            UNION ALL
            -- Cleared cheques
            SELECT amount FROM cheques
            WHERE tenant_id = $3 AND type = 'Issued' AND status = 'Cleared' AND cleared_date::date = $1::date
            UNION ALL
            -- Paid credits
            SELECT cp.amount FROM credit_purchases cp
            JOIN transactions t ON cp.transaction_id = t.id
            WHERE t.tenant_id = $3 AND cp.status = 'FullyPaid' AND cp.updated_at::date = $1::date
          ) expenses
        ),
        cash_out_today AS (
          SELECT COALESCE(SUM(amount), 0) as total
          FROM (
            -- Cash buying transactions
            SELECT amount FROM transactions
            WHERE tenant_id = $3 AND type = 'Buying' AND payment_method = 'Cash'
            AND date_time::date = $1::date
            UNION ALL
            -- Cash expenses (excluding waste/loss expenses)
            SELECT e.amount FROM expenses e
            LEFT JOIN categories c ON e.category_id = c.id
            WHERE e.tenant_id = $3 AND e.status = 'Paid' 
            AND e.payment_method = 'Cash'
            AND (c.name IS NULL OR (
              LOWER(c.name) NOT LIKE '%waste%' 
              AND LOWER(c.name) NOT LIKE '%loss%'
              AND LOWER(c.name) NOT LIKE '%inventory loss%'
            ))
            AND expense_date::date = $1::date
          ) cash_withdrawals
        ),
        bank_deposits_today AS (
          SELECT COALESCE(SUM(amount), 0) as total, COUNT(*) as count
          FROM transactions
          WHERE tenant_id = $3 AND type = 'BankDeposit'
          AND date_time::date = $1::date
        ),
        today_counts AS (
          SELECT 
            COUNT(*) FILTER (WHERE type = 'Selling') as selling_transactions,
            COUNT(*) as total_transactions
          FROM transactions
          WHERE tenant_id = $3 AND date_time::date = $1::date
        ),
        today_purchases AS (
          SELECT 
            COUNT(*) as purchase_count,
            COALESCE(SUM(amount), 0) as purchase_total
          FROM transactions
          WHERE tenant_id = $3 AND type = 'Buying' AND date_time::date = $1::date
        ),
        payment_breakdown AS (
          SELECT 
            payment_method,
            COALESCE(SUM(amount), 0) as total
          FROM transactions
          WHERE tenant_id = $3 AND type = 'Selling' AND date_time::date = $1::date
          GROUP BY payment_method
        ),
        category_sales AS (
          SELECT 
            c.name as category,
            COALESCE(SUM(ti.line_total), 0) as total
          FROM transaction_items ti
          JOIN transactions t ON ti.transaction_id = t.id
          LEFT JOIN categories c ON ti.category_id = c.id
          WHERE t.tenant_id = $3 AND t.type = 'Selling' AND t.date_time::date = $1::date
          GROUP BY c.name
          ORDER BY total DESC
          LIMIT 6
        )
        SELECT 
          (SELECT total FROM today_sales) as sales_today,
          (SELECT total FROM yesterday_sales) as sales_yesterday,
          (SELECT total FROM today_expenses) as expenses_today,
          (SELECT total FROM cash_out_today) as cash_out_today,
          (SELECT total FROM bank_deposits_today) as bank_deposits_today,
          (SELECT count FROM bank_deposits_today) as bank_deposits_count,
          (SELECT total_transactions FROM today_counts) as transactions_count,
          (SELECT selling_transactions FROM today_counts) as customers_count,
          (SELECT purchase_count FROM today_purchases) as purchases_count,
          (SELECT purchase_total FROM today_purchases) as purchases_total,
          (SELECT json_object_agg(payment_method, total) FROM payment_breakdown) as payment_mix,
        (SELECT json_agg(json_build_object('category', category, 'total', total)) FROM category_sales) as top_categories,
          (
            SELECT json_agg(json_build_object('date', day_date, 'sales', COALESCE(daily_sales, 0), 'orders', COALESCE(daily_orders, 0)))
            FROM (
              SELECT 
                d.day_date::date,
                COALESCE(SUM(t.amount), 0) as daily_sales,
                COUNT(t.id) as daily_orders
              FROM generate_series($1::date - INTERVAL '6 days', $1::date, '1 day'::interval) d(day_date)
              LEFT JOIN transactions t ON t.date_time::date = d.day_date::date 
                AND t.tenant_id = $3 
                AND t.type = 'Selling'
              GROUP BY d.day_date
              ORDER BY d.day_date ASC
            ) weekly_stats
          ) as weekly_trend
      `;

    // ==========================================
    // Run all queries in PARALLEL
    // ==========================================
    const [
      statsResult,
      trendResult,
      lowStockResult,
      expiringResult,
      negativeStockResult,
      chequesResult,
      creditsResult,
      receivableCreditsResult,
      transactionsResult
    ] = await Promise.all([
      // QUERY 1: Dashboard Stats
      client.query(statsQuery, [targetDate, yesterdayStr, user.tenant_id]),

      // QUERY 2: Hourly Sales Trend
      client.query(`
          SELECT 
            EXTRACT(HOUR FROM date_time) as hour,
            COALESCE(SUM(amount), 0) as amount,
            COUNT(*) as count
          FROM transactions
          WHERE tenant_id = $2 AND type = 'Selling' AND date_time::date = $1::date
          GROUP BY hour
          ORDER BY hour
        `, [targetDate, user.tenant_id]),

      // QUERY 3: Low Stock Items
      client.query(`
          SELECT 
            i.item_id, i.item_code, i.item_name, c.name as category_name, i.unit,
            i.current_stock, i.reorder_level, i.buying_price, i.selling_price
          FROM items i
          LEFT JOIN categories c ON i.category_id = c.id
          WHERE i.tenant_id = $1 AND i.current_stock <= i.reorder_level 
            AND i.reorder_level IS NOT NULL
            AND i.active = true
          ORDER BY (i.reorder_level - i.current_stock) DESC
          LIMIT 10
        `, [user.tenant_id]),

      // QUERY 4: Expiring Batches (Return empty array if stock_batches table doesn't exist)
      client.query(`
          SELECT 
            json_build_array() as empty_result
          WHERE false
        `).catch(() => ({ rows: [] })),

      // QUERY 5: Negative Stock Items
      client.query(`
          SELECT 
            i.item_id, i.item_code, i.item_name, c.name as category_name, i.unit,
            i.current_stock, i.reorder_level, i.buying_price, i.selling_price
          FROM items i
          LEFT JOIN categories c ON i.category_id = c.id
          WHERE i.tenant_id = $1 AND i.current_stock < 0 
            AND i.active = true
          ORDER BY i.current_stock ASC
          LIMIT 10
        `, [user.tenant_id]),

      // QUERY 6: Pending Cheques
      client.query(`
          SELECT 
            id, cheque_no, bank, amount, issue_date, due_date,
            status, type, party_name, notes
          FROM cheques
          WHERE tenant_id = $1 AND status IN ('Pending', 'Bounced')
          ORDER BY due_date ASC
          LIMIT 20
        `, [user.tenant_id]),

      // QUERY 7: Pending Credit Purchases (Payables - money we owe to suppliers)
      client.query(`
          SELECT 
            cp.id, 
            COALESCE(s.name, cp.customer_name) as supplier_name,
            cp.amount, 
            cp.paid_amount, 
            (cp.amount - COALESCE(cp.paid_amount, 0)) as due_amount,
            cp.due_date, 
            cp.status, 
            cp.notes, 
            cp.created_at, 
            'Payable' as type
          FROM credit_purchases cp
          JOIN transactions t ON cp.transaction_id = t.id
          LEFT JOIN suppliers s ON t.supplier_id = s.supplier_id
          WHERE t.tenant_id = $1 AND cp.status IN ('Pending', 'PartialPaid')
          AND t.type = 'Buying'
          ORDER BY cp.due_date ASC
          LIMIT 20
        `, [user.tenant_id]),

      // QUERY 8: Pending Receivable Credits (money customers owe us)
      client.query(`
          SELECT 
            cp.id, 
            cp.customer_name, 
            cp.amount, 
            cp.paid_amount, 
            (cp.amount - COALESCE(cp.paid_amount, 0)) as due_amount,
            cp.due_date, 
            cp.status, 
            cp.notes, 
            cp.created_at, 
            'Receivable' as type
          FROM credit_purchases cp
          JOIN transactions t ON cp.transaction_id = t.id
          WHERE t.tenant_id = $1 AND cp.status IN ('Pending', 'PartialPaid')
          AND t.type = 'Selling'
          ORDER BY cp.due_date ASC
          LIMIT 20
        `, [user.tenant_id]),

      // QUERY 9: Recent Transactions
      client.query(`
          SELECT 
            id, code, type, payment_method, date_time, amount,
            customer_name, supplier_id, notes
          FROM transactions
          WHERE tenant_id = $2 AND date_time::date = $1::date
          ORDER BY date_time DESC
          LIMIT 20
        `, [targetDate, user.tenant_id])
    ]);

    const stats = statsResult.rows[0];

    // ==========================================
    // Debug Logging
    // ==========================================
    console.log('📊 Stats from DB:', {
      sales_today: stats.sales_today,
      sales_yesterday: stats.sales_yesterday,
      transactions_count: stats.transactions_count,
      customers_count: stats.customers_count,
      purchases_count: stats.purchases_count,
      purchases_total: stats.purchases_total,
      top_categories: stats.top_categories,
      weekly_trend: stats.weekly_trend
    });

    // ==========================================
    // Build Response
    // ==========================================
    const response = {
      success: true,
      date: targetDate,
      stats: {
        sales: {
          today: parseFloat(stats.sales_today || 0),
          yesterday: parseFloat(stats.sales_yesterday || 0),
          delta: stats.sales_yesterday > 0
            ? ((parseFloat(stats.sales_today || 0) - parseFloat(stats.sales_yesterday || 0)) / parseFloat(stats.sales_yesterday || 0)) * 100
            : 0
        },
        expenses: {
          today: parseFloat(stats.expenses_today || 0)
        },
        cashOut: {
          today: parseFloat(stats.cash_out_today || 0)
        },
        bankDeposits: {
          today: parseFloat(stats.bank_deposits_today || 0),
          count: parseInt(stats.bank_deposits_count || 0)
        },
        transactions: {
          count: parseInt(stats.transactions_count || 0)
        },
        customers: {
          count: parseInt(stats.customers_count || 0)
        },
        purchases: {
          count: parseInt(stats.purchases_count || 0),
          today: parseFloat(stats.purchases_total || 0)
        },
        paymentMix: stats.payment_mix || {},
        topCategories: stats.top_categories || [],
        weeklyTrend: stats.weekly_trend || []
      },
      hourlyTrend: trendResult.rows.map(row => ({
        hour: parseInt(row.hour),
        amount: parseFloat(row.amount),
        count: parseInt(row.count)
      })),
      lowStockItems: lowStockResult.rows,
      expiringBatches: expiringResult.rows,
      negativeStockItems: negativeStockResult.rows,
      pendingCheques: chequesResult.rows,
      pendingCredits: creditsResult.rows,
      receivableCredits: receivableCreditsResult.rows,
      recentTransactions: transactionsResult.rows
    };

    console.log('✅ Batch API response prepared');

    return successResponse(res, response);

  } catch (error: any) {
    console.error('Error in batch dashboard API:', error);
    return errorResponse(res, 'Failed to fetch dashboard data', 500, error.message);
  } finally {
    client.release();
  }
});

export default router;
