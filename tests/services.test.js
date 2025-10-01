const { KubernetesService } = require('../src/services/kubernetes');
const { HolmesGPTService } = require('../src/services/holmesgpt');

describe('KubernetesService', () => {
  let k8sService;

  beforeEach(() => {
    k8sService = new KubernetesService();
  });

  test('should format pod status correctly', () => {
    const mockPod = {
      status: {
        phase: 'Running',
        containerStatuses: [
          { ready: true },
          { ready: true }
        ]
      }
    };

    const status = k8sService.formatPodStatus(mockPod);
    expect(status).toBe('Running (2/2)');
  });

  test('should handle failed pod status', () => {
    const mockPod = {
      status: {
        phase: 'Failed',
        containerStatuses: [
          { 
            ready: false,
            state: {
              waiting: {
                reason: 'ImagePullBackOff'
              }
            }
          }
        ]
      }
    };

    const status = k8sService.formatPodStatus(mockPod);
    expect(status).toBe('Failed (0/1) - ImagePullBackOff');
  });
});

describe('HolmesGPTService', () => {
  let holmesService;

  beforeEach(() => {
    holmesService = new HolmesGPTService();
  });

  test('should generate fallback analysis for failed pod', () => {
    const mockPod = {
      metadata: { name: 'test-pod', namespace: 'default' },
      status: {
        phase: 'Failed',
        containerStatuses: []
      }
    };

    const analysis = holmesService.generateFallbackAnalysis(mockPod, null, null);
    
    expect(analysis.summary).toContain('test-pod');
    expect(analysis.issues).toContain('Pod is in Failed state');
    expect(analysis.severity).toBe('critical');
  });

  test('should format analysis for Slack correctly', () => {
    const mockAnalysis = {
      summary: 'Test analysis',
      issues: ['Issue 1', 'Issue 2'],
      recommendations: ['Fix 1', 'Fix 2'],
      severity: 'warning'
    };

    const formatted = holmesService.formatAnalysisForSlack(mockAnalysis);
    
    expect(formatted).toContain('*Analysis Summary:* Test analysis');
    expect(formatted).toContain('*🚨 Issues Found:*');
    expect(formatted).toContain('*💡 Recommendations:*');
    expect(formatted).toContain('🟡 warning');
  });
});