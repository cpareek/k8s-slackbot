const { App } = require('@slack/bolt');
const express = require('express');
const { KubernetesService } = require('./services/kubernetes');
const { HolmesGPTService } = require('./services/holmesgpt');
const { SlackHandlers } = require('./handlers/slack');
require('dotenv').config();

class SlackBot {
  constructor() {
    this.app = new App({
      token: process.env.SLACK_BOT_TOKEN,
      signingSecret: process.env.SLACK_SIGNING_SECRET,
      socketMode: true,
      appToken: process.env.SLACK_APP_TOKEN,
      port: process.env.PORT || 3000
    });

    // Create Express app for health checks
    this.expressApp = express();
    this.setupHealthCheck();

    this.kubernetesService = new KubernetesService();
    this.holmesGPTService = new HolmesGPTService();
    this.slackHandlers = new SlackHandlers(this.kubernetesService, this.holmesGPTService);

    this.setupEventHandlers();
  }

  setupHealthCheck() {
    this.expressApp.use(express.json());
    
    this.expressApp.get('/health', (req, res) => {
      res.status(200).json({ 
        status: 'ok', 
        timestamp: new Date().toISOString(),
        service: 'k8s-slackbot'
      });
    });

    // Test endpoint for testing HolmesGPT integration
    this.expressApp.post('/test', async (req, res) => {
      try {
        const { text, channel = 'test', user = 'test' } = req.body;
        
        if (!text) {
          return res.status(400).json({ error: 'Missing text parameter' });
        }

        console.log(`🧪 Test request: ${text}`);
        
        // Simulate a Slack event for testing
        const mockEvent = {
          type: 'app_mention',
          text: `<@U123456> ${text}`,
          user: user,
          channel: channel,
          ts: Date.now().toString()
        };

        // Create mock client and logger
        const mockClient = {
          chat: {
            postMessage: async (params) => {
              console.log('📤 Mock Slack message:', params);
              return { ok: true };
            }
          }
        };

        const mockLogger = {
          error: (msg, error) => console.error('🚨 Mock Logger Error:', msg, error)
        };

        // Process the request through SlackHandlers
        await this.slackHandlers.handleAppMention(mockEvent, mockClient, mockLogger);
        
        res.json({
          success: true,
          message: 'Test completed successfully'
        });
        
      } catch (error) {
        console.error('Test endpoint error:', error);
        res.status(500).json({ 
          error: 'Test failed', 
          details: error.message 
        });
      }
    });
  }

  setupEventHandlers() {
    // Log all incoming events for debugging
    this.app.event(/.*/, async ({ event, logger }) => {
      console.log('🎯 Received Slack event:', {
        type: event.type,
        user: event.user,
        channel: event.channel,
        text: event.text?.substring(0, 100)
      });
    });

    // Handle app mentions
    this.app.event('app_mention', async ({ event, client, logger }) => {
      console.log('🔔 App mention event triggered');
      await this.slackHandlers.handleAppMention(event, client, logger);
    });

    // Handle direct messages
    this.app.message(async ({ message, client, logger }) => {
      console.log('💬 Message event received:', {
        type: message.type,
        channel_type: message.channel_type,
        user: message.user,
        text: message.text?.substring(0, 50)
      });
      
      if (message.channel_type === 'im') {
        await this.slackHandlers.handleDirectMessage(message, client, logger);
      }
    });

    // Slash commands
    this.app.command('/k8s-pods', async ({ command, ack, client, logger }) => {
      await ack();
      await this.slackHandlers.handlePodsCommand(command, client, logger);
    });

    this.app.command('/k8s-debug', async ({ command, ack, client, logger }) => {
      await ack();
      await this.slackHandlers.handleDebugCommand(command, client, logger);
    });

    this.app.command('/k8s-flux', async ({ command, ack, client, logger }) => {
      await ack();
      await this.slackHandlers.handleFluxCommand(command, client, logger);
    });

    this.app.command('/k8s-help', async ({ command, ack, client, logger }) => {
      await ack();
      await this.slackHandlers.handleHelpCommand(command, client, logger);
    });

    // Interactive button handlers
    this.app.action('analyze_pod', async ({ body, ack, client, logger }) => {
      await ack();
      await this.slackHandlers.handleAnalyzePodAction(body, client, logger);
    });

    this.app.action('get_logs', async ({ body, ack, client, logger }) => {
      await ack();
      await this.slackHandlers.handleGetLogsAction(body, client, logger);
    });

    this.app.action('standard_analysis', async ({ body, ack, client, logger }) => {
      await ack();
      await this.slackHandlers.handleStandardAnalysisAction(body, client, logger);
    });
  }

  async start() {
    try {
      // Start Express server for health checks
      const port = process.env.PORT || 3000;
      this.server = this.expressApp.listen(port, () => {
        console.log(`🏥 Health check server running on port ${port}`);
      });

      await this.app.start();
      console.log('⚡️ Kubernetes Slack Bot is running!');
      console.log('🔍 Ready to help with Kubernetes troubleshooting');
      
      // Test Kubernetes connection
      const isK8sConnected = await this.kubernetesService.testConnection();
      console.log(`🎯 Kubernetes connection: ${isK8sConnected ? 'Connected' : 'Failed'}`);
      
      // Test HolmesGPT connection
      const isHolmesConnected = await this.holmesGPTService.testConnection();
      console.log(`🤖 HolmesGPT connection: ${isHolmesConnected ? 'Connected' : 'Failed'}`);
      
    } catch (error) {
      console.error('Failed to start the bot:', error);
      process.exit(1);
    }
  }

  async stop() {
    try {
      await this.app.stop();
      if (this.server) {
        this.server.close();
      }
      console.log('🛑 Kubernetes Slack Bot stopped');
    } catch (error) {
      console.error('Error stopping the bot:', error);
    }
  }
}

// Handle graceful shutdown
process.on('SIGINT', async () => {
  console.log('Received SIGINT, shutting down gracefully...');
  process.exit(0);
});

process.on('SIGTERM', async () => {
  console.log('Received SIGTERM, shutting down gracefully...');
  process.exit(0);
});

// Start the bot
const bot = new SlackBot();
bot.start();

module.exports = SlackBot;