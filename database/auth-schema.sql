-- Authentication and User Management System
-- Run this after schema.sql

-- Drop existing users table if needed
DROP TABLE IF EXISTS users CASCADE;

-- Create users table with roles
CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    username VARCHAR(50) UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    full_name VARCHAR(100),
    email VARCHAR(100),
    role VARCHAR(20) NOT NULL CHECK (role IN ('super_admin', 'admin', 'moderator', 'user')),
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_by INTEGER REFERENCES users(id),
    last_login TIMESTAMP
);

-- Create index on username for fast login lookups
CREATE INDEX idx_users_username ON users(username);
CREATE INDEX idx_users_role ON users(role);
CREATE INDEX idx_users_active ON users(is_active);

-- Create sessions table for managing user sessions
CREATE TABLE user_sessions (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token TEXT UNIQUE NOT NULL,
    ip_address VARCHAR(45),
    user_agent TEXT,
    expires_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_sessions_token ON user_sessions(token);
CREATE INDEX idx_sessions_user ON user_sessions(user_id);
CREATE INDEX idx_sessions_expires ON user_sessions(expires_at);

-- Create audit log for tracking user actions
CREATE TABLE audit_log (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id),
    action VARCHAR(50) NOT NULL,
    table_name VARCHAR(50),
    record_id INTEGER,
    old_values JSONB,
    new_values JSONB,
    ip_address VARCHAR(45),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_audit_user ON audit_log(user_id);
CREATE INDEX idx_audit_action ON audit_log(action);
CREATE INDEX idx_audit_created ON audit_log(created_at);

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_users_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger for users table
CREATE TRIGGER users_updated_at_trigger
    BEFORE UPDATE ON users
    FOR EACH ROW
    EXECUTE FUNCTION update_users_updated_at();

-- Insert Super Admin (password will be hashed by backend)
-- Password: OnTheWayAdmin123
-- This is a placeholder - the actual hashed password will be inserted by the backend
INSERT INTO users (username, password_hash, full_name, role, is_active)
VALUES (
    'admin',
    '$2b$10$placeholder', -- Will be replaced by backend on first run
    'Super Administrator',
    'super_admin',
    true
);

-- Create view for user list (without password hash)
CREATE OR REPLACE VIEW v_users AS
SELECT 
    id,
    username,
    full_name,
    email,
    role,
    is_active,
    created_at,
    updated_at,
    last_login,
    created_by
FROM users;

-- Grant permissions
GRANT SELECT ON v_users TO postgres;
GRANT ALL ON users TO postgres;
GRANT ALL ON user_sessions TO postgres;
GRANT ALL ON audit_log TO postgres;

COMMENT ON TABLE users IS 'User accounts with role-based access control';
COMMENT ON TABLE user_sessions IS 'Active user session tokens';
COMMENT ON TABLE audit_log IS 'Audit trail of all user actions';
