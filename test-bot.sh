#!/bin/bash

echo "🧪 Testing Slack Bot Configuration..."

# Test if bot is running
if curl -s http://localhost:3000/health > /dev/null; then
    echo "✅ Bot health check: PASSED"
else
    echo "❌ Bot health check: FAILED - Bot not running on port 3000"
    exit 1
fi

# Test Kubernetes connection
if kubectl get pods -n toffee > /dev/null 2>&1; then
    echo "✅ Kubernetes connection: PASSED"
else
    echo "❌ Kubernetes connection: FAILED"
fi

echo ""
echo "📋 Bot Status:"
echo "- Health server: http://localhost:3000/health"
echo "- Kubernetes namespace: toffee"
echo "- Log output should show Slack connection status"
echo ""
echo "🔧 To test in Slack:"
echo "1. In your channel: @your-bot-name help"
echo "2. Direct message: help"
echo "3. Watch terminal for debug logs"