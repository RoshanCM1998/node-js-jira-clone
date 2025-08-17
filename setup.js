#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

console.log('🚀 Setting up Jira Board Application...\n');

// Check if .env exists
const envPath = path.join(__dirname, '.env');
const envTemplatePath = path.join(__dirname, 'backend', 'config', 'env.example');

if (!fs.existsSync(envPath)) {
  console.log('📋 Creating environment file...');
  try {
    const envTemplate = fs.readFileSync(envTemplatePath, 'utf8');
    fs.writeFileSync(envPath, envTemplate);
    console.log('✅ Environment file created (.env)');
  } catch (error) {
    console.log('⚠️  Could not create .env file. Please copy backend/config/env.example to .env manually');
  }
} else {
  console.log('✅ Environment file already exists');
}

// Create database directory if it doesn't exist
const dbDir = path.join(__dirname, 'backend', 'database');
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
  console.log('✅ Database directory created');
}

// Create uploads directory if it doesn't exist
const uploadsDir = path.join(__dirname, 'backend', 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
  console.log('✅ Uploads directory created');
}

// Create TEMP directory if it doesn't exist
const tempDir = path.join(__dirname, 'TEMP');
if (!fs.existsSync(tempDir)) {
  fs.mkdirSync(tempDir, { recursive: true });
  console.log('✅ TEMP directory created');
}

console.log('\n🔧 Installing dependencies...');
try {
  execSync('npm install', { stdio: 'inherit' });
  console.log('✅ Dependencies installed');
} catch (error) {
  console.log('❌ Failed to install dependencies');
  process.exit(1);
}

console.log('\n🗄️  Setting up database...');
try {
  execSync('npm run migrate', { stdio: 'inherit' });
  console.log('✅ Database migrations completed');
} catch (error) {
  console.log('❌ Failed to run database migrations');
  process.exit(1);
}

try {
  execSync('npm run seed', { stdio: 'inherit' });
  console.log('✅ Database seeded with default data');
} catch (error) {
  console.log('❌ Failed to seed database');
  process.exit(1);
}

console.log('\n🎉 Setup completed successfully!\n');
console.log('📋 Default Admin User:');
console.log('   Email: admin@jiraboard.com');
console.log('   Password: admin123\n');
console.log('🚀 To start the development server, run:');
console.log('   npm run dev\n');
console.log('📊 The server will be available at: http://localhost:3000');
console.log('🔍 Health check endpoint: http://localhost:3000/health\n');
console.log('📝 Don\'t forget to:');
console.log('   1. Update your .env file with proper values');
console.log('   2. Change the default admin password');
console.log('   3. Set up your Angular frontend in the frontend/ directory');