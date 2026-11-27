import { Client } from 'pg';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

async function createDatabase() {
    console.log('Connecting to postgres DB to create cafe_flow...');

    const client = new Client({
        host: process.env.DB_HOST,
        port: parseInt(process.env.DB_PORT || '5432'),
        database: 'postgres', // Connect to default DB
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false
    });

    try {
        await client.connect();
        console.log('✅ Connected to postgres DB');

        try {
            await client.query('CREATE DATABASE cafe_flow');
            console.log('✅ Database cafe_flow created');
        } catch (e: any) {
            if (e.code === '42P04') {
                console.log('ℹ️ Database cafe_flow already exists');
            } else {
                console.error('❌ Failed to create database:', e);
            }
        }

        await client.end();
    } catch (err) {
        console.error('❌ Connection failed:', err);
    }
}

createDatabase();
