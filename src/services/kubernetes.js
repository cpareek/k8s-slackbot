const k8s = require('@kubernetes/client-node');

class KubernetesService {
  constructor() {
    this.kc = new k8s.KubeConfig();
    this.k8sApi = null;
    this.appsV1Api = null;
    this.customObjectsApi = null;
    this.isInitialized = false;
    
    try {
      if (process.env.KUBECONFIG_PATH) {
        // Expand tilde to home directory if needed
        const kubeconfigPath = process.env.KUBECONFIG_PATH.replace(/^~/, require('os').homedir());
        this.kc.loadFromFile(kubeconfigPath);
      } else {
        this.kc.loadFromDefault();
      }
      
      // Try to create API clients
      this.k8sApi = this.kc.makeApiClient(k8s.CoreV1Api);
      this.appsV1Api = this.kc.makeApiClient(k8s.AppsV1Api);
      this.customObjectsApi = this.kc.makeApiClient(k8s.CustomObjectsApi);
      this.isInitialized = true;
      
    } catch (error) {
      console.warn('Warning: Could not initialize Kubernetes client:', error.message);
      console.warn('Kubernetes features will be limited. Please check your KUBECONFIG_PATH or current context.');
      // Create mock API clients to prevent crashes
      this.k8sApi = this.createMockApi();
      this.appsV1Api = this.createMockApi();
      this.customObjectsApi = this.createMockApi();
    }
  }

  createMockApi() {
    return new Proxy({}, {
      get: () => () => Promise.reject(new Error('Kubernetes client not initialized'))
    });
  }

  async testConnection() {
    if (!this.isInitialized) {
      return false;
    }
    
    try {
      await this.k8sApi.listNamespace();
      return true;
    } catch (error) {
      console.error('Kubernetes connection test failed:', error.message);
      return false;
    }
  }

  async getPods(namespace = 'default', labelSelector = null) {
    if (!this.isInitialized) {
      throw new Error('Kubernetes client not initialized. Check your kubeconfig.');
    }
    
    try {
      const response = await this.k8sApi.listNamespacedPod(
        namespace,
        undefined,
        undefined,
        undefined,
        undefined,
        labelSelector
      );
      return response.body.items;
    } catch (error) {
      console.error('Error getting pods:', error.message);
      throw error;
    }
  }

  async getFailedPods(namespace = 'default') {
    try {
      const pods = await this.getPods(namespace);
      return pods.filter(pod => {
        const phase = pod.status.phase;
        const containerStatuses = pod.status.containerStatuses || [];
        
        return phase === 'Failed' || 
               phase === 'Pending' ||
               containerStatuses.some(status => 
                 status.state.waiting || 
                 status.state.terminated?.exitCode !== 0 ||
                 status.restartCount > 5
               );
      });
    } catch (error) {
      console.error('Error getting failed pods:', error.message);
      throw error;
    }
  }

  async getPodLogs(podName, namespace = 'default', containerName = null, lines = 100) {
    try {
      const response = await this.k8sApi.readNamespacedPodLog(
        podName,
        namespace,
        containerName,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        lines,
        undefined
      );
      return response.body;
    } catch (error) {
      console.error('Error getting pod logs:', error.message);
      throw error;
    }
  }

  async getPodEvents(podName, namespace = 'default') {
    try {
      const response = await this.k8sApi.listNamespacedEvent(
        namespace,
        undefined,
        undefined,
        undefined,
        `involvedObject.name=${podName}`
      );
      return response.body.items.sort((a, b) => 
        new Date(b.lastTimestamp || b.eventTime) - new Date(a.lastTimestamp || a.eventTime)
      );
    } catch (error) {
      console.error('Error getting pod events:', error.message);
      throw error;
    }
  }

  async getDeployments(namespace = 'default') {
    try {
      const response = await this.appsV1Api.listNamespacedDeployment(namespace);
      return response.body.items;
    } catch (error) {
      console.error('Error getting deployments:', error.message);
      throw error;
    }
  }

  async getServices(namespace = 'default') {
    try {
      const response = await this.k8sApi.listNamespacedService(namespace);
      return response.body.items;
    } catch (error) {
      console.error('Error getting services:', error.message);
      throw error;
    }
  }

  async getFluxResources(namespace = 'flux-system') {
    try {
      const kustomizations = await this.customObjectsApi.listNamespacedCustomObject(
        'kustomize.toolkit.fluxcd.io',
        'v1beta1',
        namespace,
        'kustomizations'
      );

      const helmReleases = await this.customObjectsApi.listNamespacedCustomObject(
        'helm.toolkit.fluxcd.io',
        'v2beta1',
        namespace,
        'helmreleases'
      );

      const gitRepositories = await this.customObjectsApi.listNamespacedCustomObject(
        'source.toolkit.fluxcd.io',
        'v1beta1',
        namespace,
        'gitrepositories'
      );

      return {
        kustomizations: kustomizations.body.items,
        helmReleases: helmReleases.body.items,
        gitRepositories: gitRepositories.body.items
      };
    } catch (error) {
      console.error('Error getting Flux resources:', error.message);
      throw error;
    }
  }

  async getNamespaces() {
    try {
      const response = await this.k8sApi.listNamespace();
      return response.body.items.map(ns => ns.metadata.name);
    } catch (error) {
      console.error('Error getting namespaces:', error.message);
      throw error;
    }
  }

  formatPodStatus(pod) {
    const phase = pod.status.phase;
    const containerStatuses = pod.status.containerStatuses || [];
    const readyContainers = containerStatuses.filter(status => status.ready).length;
    const totalContainers = containerStatuses.length;
    
    let status = `${phase}`;
    if (totalContainers > 0) {
      status += ` (${readyContainers}/${totalContainers})`;
    }
    
    if (phase === 'Pending' || phase === 'Failed') {
      const waitingContainers = containerStatuses.filter(status => status.state.waiting);
      if (waitingContainers.length > 0) {
        const reasons = waitingContainers.map(status => status.state.waiting.reason).join(', ');
        status += ` - ${reasons}`;
      }
    }
    
    return status;
  }
}

module.exports = { KubernetesService };