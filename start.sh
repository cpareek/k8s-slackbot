#!/bin/bash

# Kubernetes Slack Bot Startup Script

set -e

echo "🚀 Starting Kubernetes Slack Bot Setup..."

# Check if Node.js is installed
if ! command -v node &> /dev/null; then
    echo "❌ Node.js is not installed. Please install Node.js 16+ first."
    exit 1
fi

# Check Node.js version
NODE_VERSION=$(node -v | cut -d'.' -f1 | sed 's/v//')
if [ "$NODE_VERSION" -lt 16 ]; then
    echo "❌ Node.js version 16 or higher is required. Current version: $(node -v)"
    exit 1
fi

echo "✅ Node.js $(node -v) found"

# Install dependencies
echo "📦 Installing dependencies..."
npm install

# Check if .env file exists
if [ ! -f .env ]; then
    echo "⚠️  .env file not found. Creating from .env.example..."
    cp .env.example .env
    echo "📝 Please edit .env file with your configuration before running the bot."
    echo "   Required variables:"
    echo "   - SLACK_BOT_TOKEN"
    echo "   - SLACK_SIGNING_SECRET" 
    echo "   - SLACK_APP_TOKEN"
    echo ""
    echo "   Optional variables:"
    echo "   - HOLMESGPT_API_URL"
    echo "   - HOLMESGPT_API_KEY"
    echo "   - KUBECONFIG_PATH"
    echo ""
    echo "ℹ️  See SETUP.md for detailed configuration instructions."
    exit 0
fi

echo "✅ .env file found"

# Check Kubernetes connectivity
echo "🔍 Testing Kubernetes connectivity..."
if command -v kubectl &> /dev/null; then
    if kubectl get nodes &> /dev/null; then
        echo "✅ Kubernetes connection successful"
    else
        echo "⚠️  Kubernetes connection failed. Please check your kubeconfig."
        echo "   You can still run the bot, but Kubernetes features won't work."
    fi
else
    echo "⚠️  kubectl not found. Please install kubectl for Kubernetes integration."
fi

# Check required environment variables
echo "🔧 Checking configuration..."

if [ -z "$SLACK_BOT_TOKEN" ] && ! grep -q "SLACK_BOT_TOKEN=xoxb-" .env; then
    echo "❌ SLACK_BOT_TOKEN not configured in .env"
    exit 1
fi

if [ -z "$SLACK_SIGNING_SECRET" ] && ! grep -q "SLACK_SIGNING_SECRET=" .env; then
    echo "❌ SLACK_SIGNING_SECRET not configured in .env"
    exit 1
fi

if [ -z "$SLACK_APP_TOKEN" ] && ! grep -q "SLACK_APP_TOKEN=xapp-" .env; then
    echo "❌ SLACK_APP_TOKEN not configured in .env"
    exit 1
fi

echo "✅ Basic configuration looks good"

# Start the bot
echo "🤖 Starting Kubernetes Slack Bot..."
echo "   Press Ctrl+C to stop the bot"
echo ""

npm start