class SlackHandlers {
  constructor(kubernetesService, holmesGPTService) {
    this.k8s = kubernetesService;
    this.holmes = holmesGPTService;
  }

  async handleAppMention(event, client, logger) {
    try {
      console.log('🔔 App mention received:', {
        user: event.user,
        channel: event.channel,
        text: event.text,
        ts: event.ts
      });

      const text = event.text.toLowerCase();
      const channel = event.channel;
      const user = event.user;

      // Send initial response
      await client.chat.postMessage({
        channel: channel,
        text: `Hey <@${user}>! 👋 Let me help you with Kubernetes troubleshooting...`,
        thread_ts: event.ts
      });

      if (text.includes('failed pods') || text.includes('pod issues') || text.includes('broken pods')) {
        await this.handleFailedPodsInquiry(channel, client, event.ts);
      } else if (text.includes('flux') || text.includes('gitops')) {
        await this.handleFluxInquiry(channel, client, event.ts);
      } else if (text.includes('help') || text.includes('commands')) {
        await this.sendHelpMessage(channel, client, event.ts);
      } else {
        // General question - pass to HolmesGPT
        await this.handleGeneralQuestion(text, channel, client, event.ts);
      }
    } catch (error) {
      logger.error('Error handling app mention:', error);
      console.error('🚨 App mention error:', error);
      await this.sendErrorMessage(event.channel, client, event.ts);
    }
  }

  async handleDirectMessage(message, client, logger) {
    try {
      console.log('💬 Direct message received:', {
        user: message.user,
        channel: message.channel,
        text: message.text
      });

      const channel = message.channel;
      const text = message.text.toLowerCase();

      await client.chat.postMessage({
        channel: channel,
        text: "Hi! I'm your Kubernetes troubleshooting assistant. How can I help you today? 🤖"
      });

      if (text.includes('help')) {
        await this.sendHelpMessage(channel, client);
      } else {
        await this.handleGeneralQuestion(text, channel, client);
      }
    } catch (error) {
      logger.error('Error handling direct message:', error);
      console.error('🚨 Direct message error:', error);
      await this.sendErrorMessage(message.channel, client);
    }
  }

  async handlePodsCommand(command, client, logger) {
    try {
      console.log('⚡ Slash command received:', {
        command: command.command,
        text: command.text,
        user_id: command.user_id,
        channel_id: command.channel_id
      });

      const namespace = command.text.trim() || 'default';
      const channel = command.channel_id;

      await client.chat.postMessage({
        channel: channel,
        text: `🔍 Checking pods in namespace: \`${namespace}\`...`
      });

      const pods = await this.k8s.getPods(namespace);
      const failedPods = await this.k8s.getFailedPods(namespace);

      const blocks = this.formatPodsResponse(pods, failedPods, namespace);
      
      await client.chat.postMessage({
        channel: channel,
        text: `Pod status for namespace: ${namespace}`,
        blocks: blocks
      });

    } catch (error) {
      logger.error('Error handling pods command:', error);
      console.error('🚨 Pods command error:', error);
      await this.sendErrorMessage(command.channel_id, client);
    }
  }

  async handleDebugCommand(command, client, logger) {
    try {
      const params = command.text.trim().split(' ');
      const podName = params[0];
      const namespace = params[1] || 'default';
      const channel = command.channel_id;

      if (!podName) {
        await client.chat.postMessage({
          channel: channel,
          text: "❌ Please provide a pod name. Usage: `/k8s-debug <pod-name> [namespace]`"
        });
        return;
      }

      await client.chat.postMessage({
        channel: channel,
        text: `🔍 Debugging pod \`${podName}\` in namespace \`${namespace}\`...`
      });

      await this.debugSpecificPod(podName, namespace, channel, client);

    } catch (error) {
      logger.error('Error handling debug command:', error);
      await this.sendErrorMessage(command.channel_id, client);
    }
  }

  async handleFluxCommand(command, client, logger) {
    try {
      const namespace = command.text.trim() || 'flux-system';
      const channel = command.channel_id;

      await client.chat.postMessage({
        channel: channel,
        text: `🔍 Checking Flux resources in namespace: \`${namespace}\`...`
      });

      const fluxResources = await this.k8s.getFluxResources(namespace);
      const analysis = await this.holmes.analyzeFluxResources(fluxResources);

      const formattedAnalysis = this.holmes.formatAnalysisForSlack(analysis);
      
      await client.chat.postMessage({
        channel: channel,
        text: formattedAnalysis,
        blocks: this.formatFluxResponse(fluxResources)
      });

    } catch (error) {
      logger.error('Error handling flux command:', error);
      await this.sendErrorMessage(command.channel_id, client);
    }
  }

  async handleHelpCommand(command, client, logger) {
    await this.sendHelpMessage(command.channel_id, client);
  }

  async handleAnalyzePodAction(body, client, logger) {
    try {
      const podName = body.actions[0].value;
      const namespace = body.actions[0].selected_option?.value || 'default';
      const channel = body.channel.id;

      await this.debugSpecificPod(podName, namespace, channel, client);
    } catch (error) {
      logger.error('Error handling analyze pod action:', error);
    }
  }

  async handleGetLogsAction(body, client, logger) {
    try {
      const [podName, namespace] = body.actions[0].value.split(':');
      const channel = body.channel.id;

      const logs = await this.k8s.getPodLogs(podName, namespace, null, 50);
      
      await client.chat.postMessage({
        channel: channel,
        text: `📄 Recent logs for pod \`${podName}\`:`,
        blocks: [
          {
            type: "section",
            text: {
              type: "mrkdwn",
              text: `*Logs for ${podName}:*\n\`\`\`${logs.substring(0, 2000)}\`\`\``
            }
          }
        ]
      });
    } catch (error) {
      logger.error('Error handling get logs action:', error);
    }
  }

  async handleFailedPodsInquiry(channel, client, threadTs = null) {
    try {
      const namespaces = await this.k8s.getNamespaces();
      let allFailedPods = [];

      for (const namespace of namespaces) {
        try {
          const failedPods = await this.k8s.getFailedPods(namespace);
          allFailedPods = allFailedPods.concat(
            failedPods.map(pod => ({ ...pod, namespace }))
          );
        } catch (error) {
          console.log(`Skipping namespace ${namespace}: ${error.message}`);
        }
      }

      if (allFailedPods.length === 0) {
        await client.chat.postMessage({
          channel: channel,
          text: "🎉 Great news! No failed pods found in your cluster!",
          thread_ts: threadTs
        });
        return;
      }

      const blocks = this.formatFailedPodsResponse(allFailedPods);
      
      await client.chat.postMessage({
        channel: channel,
        text: `⚠️ Found ${allFailedPods.length} problematic pod(s) in your cluster:`,
        blocks: blocks,
        thread_ts: threadTs
      });

    } catch (error) {
      console.error('Error handling failed pods inquiry:', error);
      await this.sendErrorMessage(channel, client, threadTs);
    }
  }

  async handleFluxInquiry(channel, client, threadTs = null) {
    try {
      const fluxResources = await this.k8s.getFluxResources();
      const analysis = await this.holmes.analyzeFluxResources(fluxResources);
      
      const formattedAnalysis = this.holmes.formatAnalysisForSlack(analysis);
      
      await client.chat.postMessage({
        channel: channel,
        text: formattedAnalysis,
        thread_ts: threadTs
      });

    } catch (error) {
      console.error('Error handling Flux inquiry:', error);
      await this.sendErrorMessage(channel, client, threadTs);
    }
  }

  async handleGeneralQuestion(question, channel, client, threadTs = null) {
    try {
      // Check if the question might benefit from repository integration
      const repoKeywords = ['flux', 'gitops', 'configuration', 'deployment', 'manifest', 'yaml', 'helm', 'kustomize'];
      const isRepoRelated = repoKeywords.some(keyword => question.toLowerCase().includes(keyword));
      
      let response;
      if (isRepoRelated) {
        // Use enhanced repository analysis
        response = await this.holmes.askQuestionWithRepo(question);
        
        await client.chat.postMessage({
          channel: channel,
          text: `🤖 *HolmesGPT Response (with Flux Repository Analysis):*\n${response.answer}`,
          thread_ts: threadTs
        });
      } else {
        // Use standard analysis
        response = await this.holmes.askQuestion(question);
        
        await client.chat.postMessage({
          channel: channel,
          text: `🤖 *HolmesGPT Response:*\n${response.answer}`,
          thread_ts: threadTs
        });
      }

    } catch (error) {
      console.error('Error handling general question:', error);
      await this.sendErrorMessage(channel, client, threadTs);
    }
  }

  async debugSpecificPod(podName, namespace, channel, client) {
    try {
      // Get pod details
      const pods = await this.k8s.getPods(namespace);
      const pod = pods.find(p => p.metadata.name === podName);

      if (!pod) {
        await client.chat.postMessage({
          channel: channel,
          text: `❌ Pod \`${podName}\` not found in namespace \`${namespace}\``
        });
        return;
      }

      // Get logs and events
      const [logs, events] = await Promise.all([
        this.k8s.getPodLogs(podName, namespace, null, 100).catch(() => 'No logs available'),
        this.k8s.getPodEvents(podName, namespace).catch(() => [])
      ]);

      // Analyze with HolmesGPT using Flux repository integration
      const analysis = await this.holmes.analyzeWithFluxRepo(pod, logs, events);
      const formattedAnalysis = this.holmes.formatAnalysisForSlack(analysis);

      await client.chat.postMessage({
        channel: channel,
        text: formattedAnalysis,
        blocks: [
          {
            type: "section",
            text: {
              type: "mrkdwn",
              text: formattedAnalysis
            }
          },
          {
            type: "actions",
            elements: [
              {
                type: "button",
                text: {
                  type: "plain_text",
                  text: "View Logs"
                },
                value: `${podName}:${namespace}`,
                action_id: "get_logs"
              },
              {
                type: "button",
                text: {
                  type: "plain_text",
                  text: "Standard Analysis"
                },
                value: `${podName}:${namespace}`,
                action_id: "standard_analysis"
              }
            ]
          }
        ]
      });

    } catch (error) {
      console.error('Error debugging pod:', error);
      await this.sendErrorMessage(channel, client);
    }
  }

  formatPodsResponse(pods, failedPods, namespace) {
    const runningPods = pods.filter(pod => pod.status.phase === 'Running').length;
    const totalPods = pods.length;

    const blocks = [
      {
        type: "section",
        text: {
          type: "mrkdwn",
          text: `*Pod Status Summary for \`${namespace}\`:*\n📊 Total: ${totalPods} | ✅ Running: ${runningPods} | ❌ Issues: ${failedPods.length}`
        }
      }
    ];

    if (failedPods.length > 0) {
      const podList = failedPods.slice(0, 10).map(pod => {
        const status = this.k8s.formatPodStatus(pod);
        return `• \`${pod.metadata.name}\` - ${status}`;
      }).join('\n');

      blocks.push({
        type: "section",
        text: {
          type: "mrkdwn",
          text: `*🚨 Problematic Pods:*\n${podList}`
        }
      });

      // Add action buttons for first few failed pods
      const actionElements = failedPods.slice(0, 3).map(pod => ({
        type: "button",
        text: {
          type: "plain_text",
          text: `Analyze ${pod.metadata.name}`
        },
        value: pod.metadata.name,
        action_id: "analyze_pod"
      }));

      if (actionElements.length > 0) {
        blocks.push({
          type: "actions",
          elements: actionElements
        });
      }
    }

    return blocks;
  }

  formatFailedPodsResponse(failedPods) {
    const blocks = [
      {
        type: "section",
        text: {
          type: "mrkdwn",
          text: "*🚨 Problematic Pods Found:*"
        }
      }
    ];

    const podGroups = {};
    failedPods.forEach(pod => {
      const namespace = pod.metadata.namespace;
      if (!podGroups[namespace]) {
        podGroups[namespace] = [];
      }
      podGroups[namespace].push(pod);
    });

    Object.entries(podGroups).forEach(([namespace, pods]) => {
      const podList = pods.map(pod => {
        const status = this.k8s.formatPodStatus(pod);
        return `• \`${pod.metadata.name}\` - ${status}`;
      }).join('\n');

      blocks.push({
        type: "section",
        text: {
          type: "mrkdwn",
          text: `*Namespace: \`${namespace}\`*\n${podList}`
        }
      });
    });

    return blocks;
  }

  formatFluxResponse(fluxResources) {
    const blocks = [
      {
        type: "section",
        text: {
          type: "mrkdwn",
          text: "*🔄 Flux Resources Status:*"
        }
      }
    ];

    if (fluxResources.kustomizations && fluxResources.kustomizations.length > 0) {
      const kustomizationList = fluxResources.kustomizations.map(k => {
        const ready = k.status?.conditions?.find(c => c.type === 'Ready')?.status === 'True' ? '✅' : '❌';
        return `${ready} \`${k.metadata.name}\``;
      }).join('\n');

      blocks.push({
        type: "section",
        text: {
          type: "mrkdwn",
          text: `*Kustomizations:*\n${kustomizationList}`
        }
      });
    }

    if (fluxResources.helmReleases && fluxResources.helmReleases.length > 0) {
      const helmList = fluxResources.helmReleases.map(h => {
        const ready = h.status?.conditions?.find(c => c.type === 'Ready')?.status === 'True' ? '✅' : '❌';
        return `${ready} \`${h.metadata.name}\``;
      }).join('\n');

      blocks.push({
        type: "section",
        text: {
          type: "mrkdwn",
          text: `*Helm Releases:*\n${helmList}`
        }
      });
    }

    return blocks;
  }

  async sendHelpMessage(channel, client, threadTs = null) {
    const helpText = `
🤖 *Kubernetes Troubleshooting Bot Help*

*Available Commands:*
• \`/k8s-pods [namespace]\` - List pods in namespace (default: default)
• \`/k8s-debug <pod-name> [namespace]\` - Debug specific pod with Flux repository analysis
• \`/k8s-flux [namespace]\` - Check Flux resources (default: flux-system)
• \`/k8s-help\` - Show this help message

*Mention Examples:*
• \`@bot failed pods\` - Find all failed pods
• \`@bot flux issues\` - Check Flux status
• \`@bot deployment problems\` - Analyze deployment issues with repo context
• \`@bot help\` - Show help
• \`@bot <any question>\` - Ask HolmesGPT directly

*Features:*
• 🔍 Pod troubleshooting with HolmesGPT analysis
• 📊 Cluster health monitoring
• 🔄 Flux GitOps status checking
• 📝 Automated log analysis
• 💡 AI-powered recommendations
• 🐙 **GitHub/Flux Repository Integration** - Analyzes your Flux repo for context
• 🔗 Cross-references issues with repository configuration

*GitHub Integration:*
When asking about deployment, configuration, or Flux-related issues, I'll automatically check your configured Flux repository for:
• Related configuration files
• Recent changes and commit history
• Best practices from your repository
• Similar resolved issues

Need more help? Just ask me a question! 🚀
    `;

    await client.chat.postMessage({
      channel: channel,
      text: helpText,
      thread_ts: threadTs
    });
  }

  async sendErrorMessage(channel, client, threadTs = null) {
    await client.chat.postMessage({
      channel: channel,
      text: "❌ Sorry, something went wrong. Please try again or check the bot logs.",
      thread_ts: threadTs
    });
  }

  async handleStandardAnalysisAction(body, client, logger) {
    try {
      const [podName, namespace] = body.actions[0].value.split(':');
      const channel = body.channel.id;

      await client.chat.postMessage({
        channel: channel,
        text: `🔍 Running standard analysis for pod \`${podName}\` in namespace \`${namespace}\`...`,
        thread_ts: body.message.ts
      });

      // Get pod details
      const pods = await this.k8s.getPods(namespace);
      const pod = pods.find(p => p.metadata.name === podName);

      if (!pod) {
        await client.chat.postMessage({
          channel: channel,
          text: `❌ Pod \`${podName}\` not found in namespace \`${namespace}\``,
          thread_ts: body.message.ts
        });
        return;
      }

      // Get logs and events
      const [logs, events] = await Promise.all([
        this.k8s.getPodLogs(podName, namespace, null, 100).catch(() => 'No logs available'),
        this.k8s.getPodEvents(podName, namespace).catch(() => [])
      ]);

      // Analyze with standard HolmesGPT analysis (no repository integration)
      const analysis = await this.holmes.analyzePod(pod, logs, events);
      const formattedAnalysis = this.holmes.formatAnalysisForSlack(analysis);

      await client.chat.postMessage({
        channel: channel,
        text: `📊 **Standard Analysis Results:**\n${formattedAnalysis}`,
        thread_ts: body.message.ts
      });

    } catch (error) {
      console.error('Error handling standard analysis action:', error);
      logger.error('Error handling standard analysis action:', error);
      
      await client.chat.postMessage({
        channel: body.channel.id,
        text: "❌ Sorry, something went wrong with the standard analysis. Please try again.",
        thread_ts: body.message.ts
      });
    }
  }
}

module.exports = { SlackHandlers };