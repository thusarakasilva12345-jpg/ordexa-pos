import dotenv from 'dotenv';
import path from 'path';

// Load .env from current directory or parent directory (for dist/)
const envPath = path.resolve(__dirname, process.cwd(), '.env');
console.log(`Trying to load .env from: ${envPath}`);
dotenv.config({ path: envPath });

console.log('Environment loaded:', {
    NODE_ENV: process.env.NODE_ENV,
    DB_HOST: process.env.DB_HOST,
    DB_USER: process.env.DB_USER,
    // Don't log passwords!
});
import express from 'express';
import cors from 'cors';
import authRoutes from './routes/authRoutes';
import healthRoutes from './routes/healthRoutes';
import receiptRoutes from './routes/receiptRoutes';
import staffRoutes from './routes/staffRoutes';
import customerRoutes from './routes/customerRoutes';
import categoryRoutes from './routes/categoryRoutes';
import supplierRoutes from './routes/supplierRoutes';
import inventoryRoutes from './routes/inventoryRoutes';
import salesRoutes from './routes/salesRoutes';
import transactionRoutes from './routes/transactionRoutes';
import recipeRoutes from './routes/recipeRoutes';
import reportRoutes from './routes/reportRoutes';
import dashboardRoutes from './routes/dashboardRoutes';
import expenseRoutes from './routes/expenseRoutes';
import purchaseRoutes from './routes/purchaseRoutes';
import chequeRoutes from './routes/chequeRoutes';
import batchRoutes from './routes/batchRoutes';
import scopeRoutes from './routes/scopeRoutes';
import parentChildRoutes from './routes/parentChildRoutes';
import cashBalanceRoutes from './routes/cashBalanceRoutes';
import creditPurchaseRoutes from './routes/creditPurchaseRoutes';
import migrationRoutes from './routes/migrationRoutes';
import publicRoutes from './routes/publicRoutes';
import redirectRoutes from './routes/redirectRoutes';
import userRoutes from './routes/userRoutes';
import adminRoutes from './routes/adminRoutes';
import voucherRoutes from './routes/voucherRoutes';
import bankRoutes from './routes/bankRoutes';
import bankDepositRoutes from './routes/bankDepositRoutes';



const app = express();
const port = process.env.PORT || 3000;

app.use(cors({
    origin: [
        'http://localhost:5173',
        'http://localhost:4173',
        'https://pos.thesistechhub.com',
        'https://duk2bel1w4gws.cloudfront.net'
    ],
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With']
}));
app.use(express.json());

// DEBUG: Unauthenticated endpoint to test discount data
app.get('/test123', (req, res) => {
    res.json({ message: 'test works!' });
});

app.get('/api/debug-discounts', async (req, res) => {
    try {
        const { getDatabase } = await import('./config/database');
        const db = getDatabase();
        const result = await db.query(`
            SELECT 
                item_name, 
                discount_percent, 
                discount_reason,
                tenant_id
            FROM items 
            WHERE discount_percent > 0
            LIMIT 10
        `);

        return res.json({
            message: 'Debug: Items with discounts',
            count: result.rows.length,
            items: result.rows
        });
    } catch (error: any) {
        return res.status(500).json({ error: error.message });
    }
});


// Routes
app.use('/api/admin', adminRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/health', healthRoutes);
app.use('/api/users', userRoutes);
app.use('/api/receipt', receiptRoutes);
app.use('/api/staff', staffRoutes);
app.use('/api/customers', customerRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/inventory/suppliers', supplierRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api/sales', salesRoutes);
app.use('/api/transactions', transactionRoutes);
app.use('/api/recipes', recipeRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/expenses', expenseRoutes);
app.use('/api/purchases', purchaseRoutes);
app.use('/api/cheques', chequeRoutes);
app.use('/api/batches', batchRoutes);

// Mount scope routes to /api to preserve paths like /api/scope-items
app.use('/api', scopeRoutes);

// Mount parent-child routes to /api/inventory
app.use('/api/inventory', parentChildRoutes);

app.use('/api/cash-balance', cashBalanceRoutes);
app.use('/api/credit-purchases', creditPurchaseRoutes);
app.use('/api/migrate', migrationRoutes);
app.use('/api/public', publicRoutes);
app.use('/api/vouchers', voucherRoutes);
app.use('/api/bank-accounts', bankRoutes);
app.use('/api/bank-deposits', bankDepositRoutes);
import companyRoutes from './routes/companyRoutes';
import cashRegisterRoutes from './routes/cashRegisterRoutes';

// ... (existing imports)

app.use('/api/company', companyRoutes);
app.use('/api/cash-register', cashRegisterRoutes);
app.use('/r', redirectRoutes);

app.get('/', (req, res) => {
    res.send('Express Backend is running!');
});

app.listen(port, () => {
    console.log(`Server is running on port ${port}`);
});

// Force restart for DB connection fix
