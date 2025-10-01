const axios = require('axios');

class HolmesGPTService {
  constructor() {
    this.baseURL = process.env.HOLMESGPT_API_URL || 'http://localhost:8080';
    
    // Git configuration from environment variables
    this.gitConfig = {
      repo: process.env.GIT_REPO,
      credentials: process.env.GIT_CREDENTIALS,
      branch: process.env.GIT_BRANCH || 'main'
    };
    
    this.client = axios.create({
      baseURL: this.baseURL,
      timeout: 30000,
      headers: {
        'Content-Type': 'application/json'
      }
    });

    // Initialize git configuration if available
    if (this.gitConfig.repo && this.gitConfig.credentials) {
      console.log('🔧 Git integration enabled with repo:', this.gitConfig.repo);
      this.setupGitIntegration();
    } else {
      console.log('⚠️  Git integration not configured. Set GIT_REPO and GIT_CREDENTIALS environment variables.');
    }
  }

  async setupGitIntegration() {
    try {
      // Set git configuration by making a setup request to HolmesGPT
      console.log('🔧 Configuring HolmesGPT git integration...');
      
      // First, test if we can refresh toolsets
      await this.refreshToolsets();
      
      console.log('✅ Git integration setup completed');
    } catch (error) {
      console.error('❌ Error setting up git integration:', error.message);
    }
  }

  async refreshToolsets() {
    try {
      // Try to refresh toolsets via API if available
      const response = await this.client.post('/api/toolset/refresh', {});
      console.log('✅ Toolsets refreshed successfully');
      return true;
    } catch (error) {
      console.log('ℹ️  Could not refresh toolsets via API, this is normal for some HolmesGPT versions');
      return false;
    }
  }

  async testConnection() {
    try {
      // Test with a simple question to check if HolmesGPT is responding
      const response = await this.client.post('/api/chat', {
        ask: 'test connection',
        model: 'gpt-4'
      });
      return response.status === 200;
    } catch (error) {
      console.error('HolmesGPT connection test failed:', error.message);
      return false;
    }
  }

  createEnhancedPayload(question, model = 'gpt-4') {
    const payload = {
      ask: question,
      model: model
    };

    // Add git context to the payload if git is configured
    if (this.gitConfig.repo && this.gitConfig.credentials) {
      payload.git_repo = this.gitConfig.repo;
      payload.git_branch = this.gitConfig.branch;
      // Note: We don't send credentials in the payload for security
      console.log(`🔍 Including git context: ${this.gitConfig.repo}@${this.gitConfig.branch}`);
    }

    return payload;
  }

  async analyzePod(podData, logs = null, events = null) {
    try {
      let question = `Analyze this Kubernetes pod and identify any issues. Pod: ${podData.metadata.name} in namespace ${podData.metadata.namespace}. Status: ${podData.status.phase}.`;
      
      if (logs) {
        question += ` Logs: ${logs.substring(0, 1000)}`;
      }
      if (events && events.length > 0) {
        question += ` Events: ${events.map(e => `${e.type}: ${e.reason} - ${e.message}`).join('; ')}`;
      }

      const payload = {
        ask: question,
        model: 'gpt-4'
      };

      const response = await this.client.post('/api/chat', payload);
      
      // Handle different response formats - prioritize analysis field
      let answer;
      if (response.data.analysis && typeof response.data.analysis === 'string') {
        answer = response.data.analysis;
      } else if (typeof response.data === 'string') {
        answer = response.data;
      } else if (response.data.answer && typeof response.data.answer === 'string') {
        answer = response.data.answer;
      } else if (response.data.message && typeof response.data.message === 'string') {
        answer = response.data.message;
      } else if (response.data.response && typeof response.data.response === 'string') {
        answer = response.data.response;
      } else {
        // Fallback: try to extract meaningful content, avoiding conversation_history
        console.warn('⚠️ Unexpected response format from HolmesGPT, extracting relevant content');
        const cleanResponse = { ...response.data };
        delete cleanResponse.conversation_history;
        delete cleanResponse.token_count;
        
        if (cleanResponse.analysis) {
          answer = cleanResponse.analysis;
        } else {
          answer = JSON.stringify(cleanResponse, null, 2);
        }
      }

      return {
        summary: `Pod ${podData.metadata.name} analysis`,
        answer: answer,
        severity: 'info'
      };
    } catch (error) {
      console.error('Error analyzing pod with HolmesGPT:', error.message);
      return this.generateFallbackAnalysis(podData, logs, events);
    }
  }

  async analyzeFluxResources(fluxResources) {
    try {
      const fluxSummary = JSON.stringify(fluxResources, null, 2).substring(0, 2000);
      const payload = {
        ask: `Analyze these Flux resources and identify any synchronization issues or failures: ${fluxSummary}`,
        model: 'gpt-4'
      };

      const response = await this.client.post('/api/chat', payload);
      
      // Handle different response formats - prioritize analysis field
      let answer;
      if (response.data.analysis && typeof response.data.analysis === 'string') {
        answer = response.data.analysis;
      } else if (typeof response.data === 'string') {
        answer = response.data;
      } else if (response.data.answer && typeof response.data.answer === 'string') {
        answer = response.data.answer;
      } else if (response.data.message && typeof response.data.message === 'string') {
        answer = response.data.message;
      } else if (response.data.response && typeof response.data.response === 'string') {
        answer = response.data.response;
      } else {
        // Fallback: try to extract meaningful content, avoiding conversation_history
        console.warn('⚠️ Unexpected response format from HolmesGPT, extracting relevant content');
        const cleanResponse = { ...response.data };
        delete cleanResponse.conversation_history;
        delete cleanResponse.token_count;
        
        if (cleanResponse.analysis) {
          answer = cleanResponse.analysis;
        } else {
          answer = JSON.stringify(cleanResponse, null, 2);
        }
      }

      return {
        summary: 'Flux resources analysis',
        answer: answer,
        severity: 'info'
      };
    } catch (error) {
      console.error('Error analyzing Flux resources with HolmesGPT:', error.message);
      return this.generateFallbackFluxAnalysis(fluxResources);
    }
  }

  async askQuestion(question, context = null) {
    try {
      let finalQuestion = question;
      if (context) {
        finalQuestion += ` Context: ${JSON.stringify(context).substring(0, 1000)}`;
      }

      const payload = {
        ask: finalQuestion,
        model: 'gpt-4'
      };

      console.log('🔍 Sending request to HolmesGPT:', payload);
      const response = await this.client.post('/api/chat', payload);
      console.log('📥 HolmesGPT raw response keys:', Object.keys(response.data));
      console.log('📋 HolmesGPT analysis field type:', typeof response.data.analysis);
      console.log('📋 HolmesGPT analysis field exists:', !!response.data.analysis);

      // Handle different response formats - prioritize analysis field
      let answer;
      if (response.data.analysis && typeof response.data.analysis === 'string') {
        answer = response.data.analysis;
        console.log('✅ Using analysis field from response');
      } else if (typeof response.data === 'string') {
        answer = response.data;
        console.log('✅ Using direct string response');
      } else if (response.data.answer && typeof response.data.answer === 'string') {
        answer = response.data.answer;
        console.log('✅ Using answer field from response');
      } else if (response.data.message && typeof response.data.message === 'string') {
        answer = response.data.message;
        console.log('✅ Using message field from response');
      } else if (response.data.response && typeof response.data.response === 'string') {
        answer = response.data.response;
        console.log('✅ Using response field from response');
      } else {
        // Fallback: try to extract meaningful content, avoiding conversation_history
        console.warn('⚠️ Unexpected response format from HolmesGPT, extracting relevant content');
        
        // Try to extract just the essential fields, avoiding large arrays like conversation_history
        const cleanResponse = { ...response.data };
        delete cleanResponse.conversation_history; // Remove the large conversation history
        delete cleanResponse.token_count; // Remove token count if present
        
        if (cleanResponse.analysis) {
          answer = cleanResponse.analysis;
          console.log('✅ Using analysis from cleaned response');
        } else if (Object.keys(cleanResponse).length === 1) {
          // If only one field remains, use it
          const singleField = Object.values(cleanResponse)[0];
          answer = typeof singleField === 'string' ? singleField : JSON.stringify(singleField, null, 2);
        } else {
          answer = JSON.stringify(cleanResponse, null, 2);
        }
      }

      return {
        answer: answer,
        confidence: 1,
        suggestions: []
      };
    } catch (error) {
      console.error('Error asking question to HolmesGPT:', error.message);
      return {
        answer: "I'm having trouble connecting to HolmesGPT right now. Please check the connection and try again.",
        confidence: 0,
        suggestions: []
      };
    }
  }

  async analyzeWithFluxRepo(podData, logs = null, events = null) {
    try {
      let question = `I have a Kubernetes issue with pod ${podData.metadata.name} in namespace ${podData.metadata.namespace}. Status: ${podData.status.phase}. 
      
Please:
1. Check the Flux repository for relevant configuration files that might be causing this issue
2. Look for similar issues in the repository's pull requests or commit history
3. Analyze the pod configuration against best practices from the repository
4. Suggest fixes based on patterns from the Flux repository

Pod details: ${JSON.stringify(podData, null, 2).substring(0, 1500)}`;

      if (logs) {
        question += `\n\nRecent logs: ${logs.substring(0, 1000)}`;
      }
      if (events && events.length > 0) {
        question += `\n\nKubernetes events: ${events.map(e => `${e.type}: ${e.reason} - ${e.message}`).join('; ')}`;
      }

      const payload = this.createEnhancedPayload(question);

      console.log('🔍 Sending Flux repository analysis request to HolmesGPT');
      const response = await this.client.post('/api/chat', payload);
      
      // Handle different response formats
      let answer;
      if (response.data.analysis && typeof response.data.analysis === 'string') {
        answer = response.data.analysis;
      } else if (typeof response.data === 'string') {
        answer = response.data;
      } else if (response.data.answer && typeof response.data.answer === 'string') {
        answer = response.data.answer;
      } else if (response.data.message && typeof response.data.message === 'string') {
        answer = response.data.message;
      } else if (response.data.response && typeof response.data.response === 'string') {
        answer = response.data.response;
      } else {
        console.warn('⚠️ Unexpected response format from HolmesGPT');
        const cleanResponse = { ...response.data };
        delete cleanResponse.conversation_history;
        delete cleanResponse.token_count;
        
        if (cleanResponse.analysis) {
          answer = cleanResponse.analysis;
        } else {
          answer = JSON.stringify(cleanResponse, null, 2);
        }
      }

      return {
        summary: 'Analysis with Flux Repository Integration',
        answer: answer,
        severity: 'info'
      };
    } catch (error) {
      console.error('Error analyzing with Flux repository:', error.message);
      return {
        summary: 'Flux Repository Analysis (Fallback)',
        answer: `Unable to connect to HolmesGPT for Flux repository analysis. Git integration is ${this.gitConfig.repo ? 'configured' : 'not configured'}. ${this.gitConfig.repo ? 'Check HolmesGPT service status.' : 'Please set GIT_REPO and GIT_CREDENTIALS environment variables.'}`,
        severity: 'warning'
      };
    }
  }

  async askQuestionWithRepo(question) {
    try {
      const enhancedQuestion = `${question}

Please also check the configured GitHub/Flux repository for:
- Related configuration files
- Similar issues or solutions in commit history
- Best practices from the repository
- Any recent changes that might be relevant`;

      const payload = this.createEnhancedPayload(enhancedQuestion);

      console.log('🔍 Sending repository-enhanced question to HolmesGPT');
      const response = await this.client.post('/api/chat', payload);
      
      // Handle different response formats
      let answer;
      if (response.data.analysis && typeof response.data.analysis === 'string') {
        answer = response.data.analysis;
      } else if (typeof response.data === 'string') {
        answer = response.data;
      } else if (response.data.answer && typeof response.data.answer === 'string') {
        answer = response.data.answer;
      } else if (response.data.message && typeof response.data.message === 'string') {
        answer = response.data.message;
      } else if (response.data.response && typeof response.data.response === 'string') {
        answer = response.data.response;
      } else {
        console.warn('⚠️ Unexpected response format from HolmesGPT');
        const cleanResponse = { ...response.data };
        delete cleanResponse.conversation_history;
        delete cleanResponse.token_count;
        
        if (cleanResponse.analysis) {
          answer = cleanResponse.analysis;
        } else {
          answer = JSON.stringify(cleanResponse, null, 2);
        }
      }

      return {
        answer: answer,
        confidence: 1,
        suggestions: []
      };
    } catch (error) {
      console.error('Error asking repository-enhanced question to HolmesGPT:', error.message);
      return {
        answer: `Unable to connect to HolmesGPT for repository analysis. Git integration is ${this.gitConfig.repo ? 'configured' : 'not configured'}. ${this.gitConfig.repo ? 'Check HolmesGPT service status.' : 'Please set GIT_REPO and GIT_CREDENTIALS environment variables.'}`,
        confidence: 0,
        suggestions: []
      };
    }
  }

  async diagnoseCluster(namespace = 'default') {
    try {
      const payload = {
        ask: `Diagnose the overall health of the Kubernetes cluster in namespace: ${namespace}. List any problematic pods, services, or deployments.`,
        model: 'gpt-4'
      };

      const response = await this.client.post('/api/chat', payload);
      
      // Handle different response formats - prioritize analysis field
      let diagnosis;
      if (response.data.analysis && typeof response.data.analysis === 'string') {
        diagnosis = response.data.analysis;
      } else if (typeof response.data === 'string') {
        diagnosis = response.data;
      } else if (response.data.answer && typeof response.data.answer === 'string') {
        diagnosis = response.data.answer;
      } else if (response.data.message && typeof response.data.message === 'string') {
        diagnosis = response.data.message;
      } else if (response.data.response && typeof response.data.response === 'string') {
        diagnosis = response.data.response;
      } else {
        // Fallback: try to extract meaningful content, avoiding conversation_history
        console.warn('⚠️ Unexpected response format from HolmesGPT, extracting relevant content');
        const cleanResponse = { ...response.data };
        delete cleanResponse.conversation_history;
        delete cleanResponse.token_count;
        
        if (cleanResponse.analysis) {
          diagnosis = cleanResponse.analysis;
        } else {
          diagnosis = JSON.stringify(cleanResponse, null, 2);
        }
      }

      return {
        diagnosis: diagnosis,
        recommendations: [],
        severity: "info"
      };
    } catch (error) {
      console.error('Error diagnosing cluster with HolmesGPT:', error.message);
      return {
        diagnosis: "Unable to perform cluster diagnosis at this time.",
        recommendations: [],
        severity: "unknown"
      };
    }
  }

  generateFallbackAnalysis(pod, logs, events) {
    const analysis = {
      summary: `Pod ${pod.metadata.name} analysis (fallback mode)`,
      issues: [],
      recommendations: [],
      severity: 'info'
    };

    // Basic analysis based on pod status
    if (pod.status.phase === 'Failed') {
      analysis.issues.push('Pod is in Failed state');
      analysis.severity = 'critical';
      analysis.recommendations.push('Check pod logs and events for error details');
    }

    if (pod.status.phase === 'Pending') {
      analysis.issues.push('Pod is stuck in Pending state');
      analysis.severity = 'warning';
      analysis.recommendations.push('Check resource requirements and node availability');
    }

    // Check container statuses
    const containerStatuses = pod.status.containerStatuses || [];
    containerStatuses.forEach(status => {
      if (status.restartCount > 5) {
        analysis.issues.push(`Container ${status.name} has high restart count: ${status.restartCount}`);
        analysis.severity = 'warning';
        analysis.recommendations.push(`Investigate why ${status.name} container keeps restarting`);
      }

      if (status.state.waiting) {
        analysis.issues.push(`Container ${status.name} is waiting: ${status.state.waiting.reason}`);
        if (status.state.waiting.reason === 'ImagePullBackOff') {
          analysis.recommendations.push('Check if the container image exists and is accessible');
        }
      }
    });

    // Analyze events if available
    if (events && events.length > 0) {
      const warningEvents = events.filter(event => event.type === 'Warning');
      warningEvents.forEach(event => {
        analysis.issues.push(`Event: ${event.reason} - ${event.message}`);
      });
    }

    return analysis;
  }

  generateFallbackFluxAnalysis(fluxResources) {
    const analysis = {
      summary: 'Flux resources analysis (fallback mode)',
      issues: [],
      recommendations: [],
      severity: 'info'
    };

    // Analyze Kustomizations
    if (fluxResources.kustomizations) {
      fluxResources.kustomizations.forEach(kustomization => {
        const conditions = kustomization.status?.conditions || [];
        const readyCondition = conditions.find(c => c.type === 'Ready');
        
        if (readyCondition && readyCondition.status !== 'True') {
          analysis.issues.push(`Kustomization ${kustomization.metadata.name} is not ready: ${readyCondition.message}`);
          analysis.severity = 'warning';
          analysis.recommendations.push(`Check the source repository and path for ${kustomization.metadata.name}`);
        }
      });
    }

    // Analyze Helm Releases
    if (fluxResources.helmReleases) {
      fluxResources.helmReleases.forEach(release => {
        const conditions = release.status?.conditions || [];
        const readyCondition = conditions.find(c => c.type === 'Ready');
        
        if (readyCondition && readyCondition.status !== 'True') {
          analysis.issues.push(`HelmRelease ${release.metadata.name} is not ready: ${readyCondition.message}`);
          analysis.severity = 'warning';
          analysis.recommendations.push(`Check the Helm chart and values for ${release.metadata.name}`);
        }
      });
    }

    return analysis;
  }

  formatAnalysisForSlack(analysis) {
    let message = '';
    
    if (analysis.summary) {
      message += `*${analysis.summary}*\n\n`;
    }
    
    if (analysis.answer) {
      message += `${analysis.answer}\n\n`;
    } else if (analysis.diagnosis) {
      message += `${analysis.diagnosis}\n\n`;
    }
    
    if (analysis.issues && analysis.issues.length > 0) {
      message += `*🚨 Issues Found:*\n`;
      analysis.issues.forEach(issue => {
        message += `• ${issue}\n`;
      });
      message += '\n';
    }

    if (analysis.recommendations && analysis.recommendations.length > 0) {
      message += `*💡 Recommendations:*\n`;
      analysis.recommendations.forEach(rec => {
        message += `• ${rec}\n`;
      });
      message += '\n';
    }

    const severityEmoji = {
      critical: '🔴',
      warning: '🟡',
      info: '🔵',
      unknown: '⚪'
    };

    if (analysis.severity) {
      message += `*Severity:* ${severityEmoji[analysis.severity] || '🔵'} ${analysis.severity}`;
    }

    return message.trim();
  }
}

module.exports = { HolmesGPTService };