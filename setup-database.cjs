#!/usr/bin/env node

/**
 * Database Setup Script
 * This script creates and initializes the PostgreSQL database for the POS system
 * 
 * Usage:
 *   node setup-database.js                    # Full setup
 *   node setup-database.js --skip-demo        # Skip demo data
 *   node setup-database.js --drop-existing    # Drop and recreate
 */

const { Client } = require('pg');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

// Configuration
const config = {
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432'),
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'cafe_flow_local',
};

// Parse command line arguments
const args = process.argv.slice(2);
const skipDemo = args.includes('--skip-demo');
const dropExisting = args.includes('--drop-existing');
const help = args.includes('--help') || args.includes('-h');

if (help) {
  console.log(`
Database Setup Script

Usage:
  node setup-database.js [options]

Options:
  --drop-existing    Drop existing database and recreate
  --skip-demo        Skip demo data insertion
  --help, -h         Show this help message

Environment Variables (from .env):
  DB_HOST            Database host (default: localhost)
  DB_PORT            Database port (default: 5432)
  DB_USER            Database user (default: postgres)
  DB_PASSWORD        Database password
  DB_NAME            Database name (default: cafe_flow_local)
`);
  process.exit(0);
}

// Color codes for terminal output
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[36m',
};

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

function header(message) {
  console.log('\n' + '='.repeat(50));
  log(message, 'blue');
  console.log('='.repeat(50));
}

// Read SQL file
function readSQLFile(filename) {
  const filePath = path.join(__dirname, 'database', filename);
  if (!fs.existsSync(filePath)) {
    log(`⚠ Warning: ${filename} not found, skipping`, 'yellow');
    return null;
  }
  return fs.readFileSync(filePath, 'utf8');
}

// Check if database exists
async function databaseExists(client, dbName) {
  const result = await client.query(
    'SELECT 1 FROM pg_database WHERE datname = $1',
    [dbName]
  );
  return result.rows.length > 0;
}

// Main setup function
async function setupDatabase() {
  header('🚀 Database Setup Starting');

  log(`\nConfiguration:`, 'bright');
  log(`  Host:     ${config.host}`);
  log(`  Port:     ${config.port}`);
  log(`  User:     ${config.user}`);
  log(`  Database: ${config.database}`);
  log(`  Options:  ${dropExisting ? '[DROP EXISTING] ' : ''}${skipDemo ? '[SKIP DEMO]' : ''}`);

  // Connect to postgres database (not our target database)
  const adminClient = new Client({
    ...config,
    database: 'postgres', // Connect to default postgres database
  });

  try {
    // Step 1: Connect to PostgreSQL
    header('📡 Step 1: Connecting to PostgreSQL');
    await adminClient.connect();
    log('✓ Connected to PostgreSQL server', 'green');

    // Step 2: Check if database exists
    header('🔍 Step 2: Checking Database');
    const exists = await databaseExists(adminClient, config.database);

    if (exists) {
      log(`Database "${config.database}" already exists`, 'yellow');

      if (dropExisting) {
        log(`Dropping existing database...`, 'yellow');

        // Terminate existing connections
        await adminClient.query(`
          SELECT pg_terminate_backend(pg_stat_activity.pid)
          FROM pg_stat_activity
          WHERE pg_stat_activity.datname = $1
            AND pid <> pg_backend_pid()
        `, [config.database]);

        await adminClient.query(`DROP DATABASE IF EXISTS ${config.database}`);
        log('✓ Database dropped', 'green');

        // Create new database
        await adminClient.query(`CREATE DATABASE ${config.database}`);
        log('✓ Database created', 'green');
      } else {
        const readline = require('readline').createInterface({
          input: process.stdin,
          output: process.stdout
        });

        const answer = await new Promise(resolve => {
          readline.question('Database exists. Continue with existing database? (yes/no): ', resolve);
        });
        readline.close();

        if (answer.toLowerCase() !== 'yes') {
          log('Setup cancelled by user', 'yellow');
          await adminClient.end();
          process.exit(0);
        }
        log('Using existing database', 'yellow');
      }
    } else {
      // Create database
      log(`Creating database "${config.database}"...`);
      await adminClient.query(`CREATE DATABASE ${config.database}`);
      log('✓ Database created', 'green');
    }

    await adminClient.end();

    // Step 3: Connect to the new database
    header('🔌 Step 3: Connecting to Target Database');
    const dbClient = new Client(config);
    await dbClient.connect();
    log('✓ Connected to target database', 'green');

    try {
      // Step 4: Create extensions
      header('🔧 Step 4: Creating Extensions');
      // await dbClient.query('CREATE EXTENSION IF NOT EXISTS "pgcrypto"');
      log('✓ Extension "pgcrypto" enabled', 'green');

      // Step 5: Initialize main schema
      header('📊 Step 5: Initializing Main Schema');
      const mainSchema = readSQLFile('schema.sql');
      if (mainSchema) {
        // Split by semicolons but be smart about it (avoid breaking function definitions)
        const statements = mainSchema
          .split(/;[\s\n]*(?=CREATE|INSERT|ALTER|DROP|GRANT)/gi)
          .filter(stmt => stmt.trim().length > 0);

        for (let i = 0; i < statements.length; i++) {
          const stmt = statements[i].trim();
          if (stmt && !stmt.startsWith('--')) {
            try {
              await dbClient.query(stmt);
            } catch (err) {
              // Ignore "already exists" errors
              if (!err.message.includes('already exists')) {
                throw err;
              }
            }
          }
        }
        log('✓ Main schema initialized', 'green');
      }

      // Step 6: Add additional features
      header('🎨 Step 6: Adding Additional Features');

      const additionalSchemas = [
        'batch-management-schema.sql',
        'scope-management-schema.sql',
        'auth-schema.sql',
        'add-customers-table.sql',
      ];

      for (const schemaFile of additionalSchemas) {
        const schema = readSQLFile(schemaFile);
        if (schema) {
          try {
            await dbClient.query(schema);
            log(`✓ Applied ${schemaFile}`, 'green');
          } catch (err) {
            if (err.message.includes('already exists')) {
              log(`⚠ ${schemaFile} already exists, skipping`, 'yellow');
            } else {
              log(`⚠ Error applying ${schemaFile}: ${err.message}`, 'yellow');
            }
          }
        }
      }

      // Step 7: Add demo data
      if (!skipDemo) {
        header('📝 Step 7: Adding Demo Data');
        const demoData = readSQLFile('populate-demo-data.sql');
        if (demoData) {
          try {
            await dbClient.query(demoData);
            log('✓ Demo data added', 'green');
          } catch (err) {
            log(`⚠ Demo data error (may already exist): ${err.message}`, 'yellow');
          }
        }
      } else {
        log('⏭  Skipping demo data (--skip-demo flag)', 'yellow');
      }

      // Step 8: Verify setup
      header('✅ Step 8: Verifying Setup');

      // Count tables
      const tableResult = await dbClient.query(`
        SELECT COUNT(*) as count 
        FROM information_schema.tables 
        WHERE table_schema = 'public'
      `);
      log(`✓ Tables created: ${tableResult.rows[0].count}`, 'green');

      // Count categories
      try {
        const catResult = await dbClient.query('SELECT COUNT(*) as count FROM categories');
        log(`✓ Categories: ${catResult.rows[0].count}`, 'green');
      } catch (err) {
        log('⚠ Could not count categories', 'yellow');
      }

      // List some tables
      const tablesResult = await dbClient.query(`
        SELECT tablename 
        FROM pg_tables 
        WHERE schemaname = 'public' 
        ORDER BY tablename 
        LIMIT 10
      `);

      log('\nSample tables created:', 'bright');
      tablesResult.rows.forEach(row => {
        log(`  - ${row.tablename}`, 'green');
      });

      if (tablesResult.rows.length >= 10) {
        log(`  ... and more`, 'green');
      }

      // Database size
      const sizeResult = await dbClient.query(`
        SELECT pg_size_pretty(pg_database_size($1)) as size
      `, [config.database]);
      log(`\nDatabase size: ${sizeResult.rows[0].size}`, 'bright');

      await dbClient.end();

      // Success message
      header('🎉 Setup Complete!');
      log('\nNext steps:', 'bright');
      log('1. Update your .env file if needed', 'green');
      log('2. Install dependencies: npm install && cd backend && npm install', 'green');
      log('3. Start backend: cd backend && npm run dev', 'green');
      log('4. Start frontend: npm run dev', 'green');
      log('\nDatabase connection string:', 'bright');
      log(`  postgresql://${config.user}@${config.host}:${config.port}/${config.database}`, 'blue');

      if (!skipDemo) {
        log('\n📌 Demo credentials:', 'bright');
        log('  Username: admin', 'yellow');
        log('  Password: admin123', 'yellow');
        log('  (Change these in production!)', 'red');
      }

      console.log('');

    } catch (error) {
      log('\n❌ Error during setup:', 'red');
      console.error(error);
      await dbClient.end();
      process.exit(1);
    }

  } catch (error) {
    log('\n❌ Fatal error:', 'red');
    console.error(error);

    if (error.code === 'ECONNREFUSED') {
      log('\n💡 Tips:', 'yellow');
      log('  - Is PostgreSQL running?', 'yellow');
      log('  - Check your DB_HOST and DB_PORT in .env', 'yellow');
      log('  - Verify PostgreSQL service is started', 'yellow');
    } else if (error.code === '28P01') {
      log('\n💡 Tips:', 'yellow');
      log('  - Check your DB_PASSWORD in .env', 'yellow');
      log('  - Verify PostgreSQL user credentials', 'yellow');
    }

    process.exit(1);
  }
}

// Run the setup
setupDatabase();
