# Setup Instructions for Kubernetes Slack Bot

## Quick Start

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Copy and configure environment:**
   ```bash
   cp .env.example .env
   # Edit .env with your values
   ```

3. **Start the bot:**
   ```bash
   npm start
   ```

## Slack App Configuration

### Step 1: Create Slack App

1. Go to https://api.slack.com/apps
2. Click "Create New App" → "From scratch"
3. Name: "Kubernetes Bot"
4. Select your workspace

### Step 2: Configure Basic Information

1. Go to "Basic Information"
2. Add app description: "Kubernetes troubleshooting assistant with HolmesGPT integration"
3. Add app icon (optional)

### Step 3: Enable Socket Mode

1. Go to "Socket Mode"
2. Enable Socket Mode
3. Generate App-Level Token:
   - Token Name: "Socket Mode Token"
   - Scopes: `connections:write`
   - Copy the token → `SLACK_APP_TOKEN` in .env

### Step 4: Configure Bot User

1. Go to "OAuth & Permissions"
2. Scroll to "Scopes" → "Bot Token Scopes"
3. Add these scopes:
   - `app_mentions:read`
   - `channels:read`
   - `chat:write`
   - `commands`
   - `im:read`
   - `im:write`
   - `users:read`

### Step 5: Install App

1. Click "Install to Workspace"
2. Copy "Bot User OAuth Token" → `SLACK_BOT_TOKEN` in .env

### Step 6: Get Signing Secret

1. Go to "Basic Information"
2. Copy "Signing Secret" → `SLACK_SIGNING_SECRET` in .env

### Step 7: Create Slash Commands

Go to "Slash Commands" and create these commands:

#### /k8s-pods
- Command: `/k8s-pods`
- Request URL: `https://your-domain.com/slack/events` (or leave empty for Socket Mode)
- Short Description: "List pods in namespace"
- Usage Hint: `[namespace]`

#### /k8s-debug
- Command: `/k8s-debug`
- Request URL: `https://your-domain.com/slack/events`
- Short Description: "Debug specific pod"
- Usage Hint: `<pod-name> [namespace]`

#### /k8s-flux
- Command: `/k8s-flux`
- Request URL: `https://your-domain.com/slack/events`
- Short Description: "Check Flux resources"
- Usage Hint: `[namespace]`

#### /k8s-help
- Command: `/k8s-help`
- Request URL: `https://your-domain.com/slack/events`
- Short Description: "Show help"

### Step 8: Configure Event Subscriptions

1. Go to "Event Subscriptions"
2. Enable Events
3. Request URL: `https://your-domain.com/slack/events` (or leave empty for Socket Mode)
4. Subscribe to Bot Events:
   - `app_mention`
   - `message.im`

### Step 9: Configure Interactivity

1. Go to "Interactivity & Shortcuts"
2. Enable Interactivity
3. Request URL: `https://your-domain.com/slack/events`

## Kubernetes Setup

### RBAC Configuration

Apply the Kubernetes manifests:

```bash
kubectl apply -f k8s-deployment.yaml
```

This creates:
- ServiceAccount for the bot
- ClusterRole with read permissions
- ClusterRoleBinding
- Deployment and Service

### Local Development RBAC

For local development, ensure your kubeconfig has these permissions:

```yaml
apiVersion: rbac.authorization.k8s.io/v1
kind: ClusterRole
metadata:
  name: k8s-slackbot-dev
rules:
- apiGroups: [""]
  resources: ["pods", "services", "events", "namespaces"]
  verbs: ["get", "list", "watch"]
- apiGroups: [""]
  resources: ["pods/log"]
  verbs: ["get"]
- apiGroups: ["apps"]
  resources: ["deployments", "replicasets"]
  verbs: ["get", "list", "watch"]
- apiGroups: ["kustomize.toolkit.fluxcd.io"]
  resources: ["kustomizations"]
  verbs: ["get", "list", "watch"]
- apiGroups: ["helm.toolkit.fluxcd.io"]
  resources: ["helmreleases"]
  verbs: ["get", "list", "watch"]
- apiGroups: ["source.toolkit.fluxcd.io"]
  resources: ["gitrepositories", "helmrepositories", "buckets"]
  verbs: ["get", "list", "watch"]
```

## HolmesGPT Setup (Optional)

### Option 1: Use existing HolmesGPT deployment

```bash
# Set in .env
HOLMESGPT_API_URL=http://your-holmesgpt-service:8080
HOLMESGPT_API_KEY=your-api-key
```

### Option 2: Deploy HolmesGPT with Docker Compose

```bash
# Start with HolmesGPT
docker-compose --profile holmesgpt up
```

### Option 3: Run without HolmesGPT

The bot works with fallback analysis if HolmesGPT is not available. Just omit the HolmesGPT environment variables.

## Testing

### Test Kubernetes Connection

```bash
npm start
# Look for: "🎯 Kubernetes connection: Connected"
```

### Test Slack Integration

1. Invite the bot to a channel: `/invite @your-bot-name`
2. Test mention: `@your-bot-name help`
3. Test command: `/k8s-help`

### Test Pod Analysis

```bash
# Create a test failing pod
kubectl run test-pod --image=nonexistent:latest

# In Slack
@your-bot-name failed pods
```

## Troubleshooting

### Common Issues

1. **"Bot User OAuth Token" not found**
   - Ensure you've installed the app to your workspace
   - Check the token starts with `xoxb-`

2. **"Kubernetes connection: Failed"**
   - Verify kubeconfig path
   - Check RBAC permissions
   - Test with: `kubectl get pods`

3. **Commands not working**
   - Verify slash commands are created in Slack app
   - Check Socket Mode is enabled
   - Ensure app is installed in workspace

4. **"HolmesGPT connection: Failed"**
   - This is optional - bot works without it
   - Check API URL and connectivity
   - Verify API key if required

### Debug Mode

```bash
NODE_ENV=development npm run dev
```

### Logs

```bash
# Production logs
docker-compose logs -f k8s-slackbot

# Development logs
npm run dev
```

## Production Deployment

### Docker

```bash
# Build image
docker build -t k8s-slackbot .

# Run with docker-compose
docker-compose up -d
```

### Kubernetes

```bash
# Update image in k8s-deployment.yaml
# Deploy
kubectl apply -f k8s-deployment.yaml

# Check status
kubectl get pods -l app=k8s-slackbot
kubectl logs deployment/k8s-slackbot
```

### Environment Variables for Production

```bash
# Required
SLACK_BOT_TOKEN=xoxb-...
SLACK_SIGNING_SECRET=...
SLACK_APP_TOKEN=xapp-...

# Optional
HOLMESGPT_API_URL=http://holmesgpt-service:8080
HOLMESGPT_API_KEY=...
K8S_NAMESPACE=default
NODE_ENV=production
```

## Support

- Create issues for bugs or feature requests
- Check logs for detailed error information
- Test individual components (Slack, Kubernetes, HolmesGPT) separately