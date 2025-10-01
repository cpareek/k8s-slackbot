# GitHub Integration for HolmesGPT Bot

This document explains how to integrate your GitHub/Flux repository with the HolmesGPT Slack bot for enhanced Kubernetes troubleshooting.

## Overview

The GitHub integration allows HolmesGPT to:
- Access your Flux repository configuration files
- Analyze recent changes that might affect deployments
- Reference best practices from your repository
- Cross-reference issues with commit history
- Suggest fixes based on existing configurations

## Prerequisites

1. **GitHub Repository**: A Flux/GitOps repository containing your Kubernetes manifests
2. **GitHub Personal Access Token** with appropriate scopes:
   - `public_repo` for public repositories
   - `repo` for private repositories
   - `pull_requests:write` for creating/updating PRs (optional)
3. **HolmesGPT** running locally or remotely
4. **Flux** (optional but recommended for GitOps workflows)

## Quick Setup

Run the automated setup script:

```bash
./setup-github-integration.sh
```

This script will:
1. Check if HolmesGPT is running
2. Prompt for your GitHub repository and token
3. Update the HolmesGPT configuration
4. Refresh the toolsets
5. Test the integration

## Manual Configuration

### 1. Create GitHub Personal Access Token

1. Go to [GitHub Settings > Developer settings > Personal access tokens](https://github.com/settings/tokens)
2. Click "Generate new token (classic)"
3. Select appropriate scopes:
   - For public repos: `public_repo`
   - For private repos: `repo`
   - For PR management: `pull_requests:write`
4. Copy the generated token

### 2. Configure HolmesGPT

Edit or create `~/.holmes/config.yaml`:

```yaml
toolsets:
  git:
    enabled: true
    config:
      git_repo: "your-org/your-flux-repo"  # Replace with your repo
      git_credentials: "your-github-token"  # Your GitHub token
      git_branch: "main"  # Your default branch
```

### 3. Set Environment Variables (Alternative)

You can also use environment variables instead of the config file:

```bash
export GIT_REPO="your-org/your-flux-repo"
export GIT_CREDENTIALS="your-github-token"
export GIT_BRANCH="main"
```

### 4. Refresh Toolsets

```bash
holmes toolset refresh
```

### 5. Test Configuration

```bash
holmes ask "List the files in the GitHub repository and read the README file"
```

## Bot Features with GitHub Integration

### Enhanced Analysis

When you ask questions related to:
- Flux/GitOps issues
- Deployment problems
- Configuration errors
- Manifest validation

The bot will automatically:
1. Check your repository for related files
2. Analyze recent commits for changes
3. Reference existing configurations
4. Suggest fixes based on repository patterns

### Commands with GitHub Integration

#### `/k8s-debug <pod-name> [namespace]`
Now includes Flux repository analysis:
- Checks for related manifests in your repo
- Analyzes recent changes that might affect the pod
- Compares current state with repository configuration
- Suggests fixes based on repository best practices

#### Mention Examples
- `@bot deployment issues` - Enhanced with repository context
- `@bot flux configuration problems` - Analyzes both cluster and repo
- `@bot why is my pod failing` - Cross-references with repo configs

### Automatic Repository Context

The bot automatically detects when questions might benefit from repository analysis based on keywords:
- `flux`, `gitops`, `configuration`, `deployment`
- `manifest`, `yaml`, `helm`, `kustomize`

## GitHub Toolset Capabilities

The GitHub integration provides these capabilities:

| Function | Description |
|----------|-------------|
| `git_read_file_with_line_numbers` | Read files from your repo with line numbers |
| `git_list_files` | List all files and directories recursively |
| `git_list_open_prs` | Show open pull requests |
| `git_execute_changes` | Make changes and create PRs |
| `git_update_pr` | Update existing PRs |

## Example Interactions

### Before GitHub Integration
```
User: @bot my nginx pod is failing
Bot: Based on the pod logs, it appears to be a configuration issue...
```

### After GitHub Integration
```
User: @bot my nginx pod is failing
Bot: Based on the pod logs and your Flux repository analysis:

1. **Pod Issue**: Configuration error in container startup
2. **Repository Check**: Found nginx-deployment.yaml in /apps/nginx/
3. **Recent Changes**: Commit abc123 modified the configmap 2 hours ago
4. **Recommendation**: The environment variable APP_PORT was changed from 80 to 8080 
   in the configmap, but the deployment still references port 80
5. **Suggested Fix**: Update the deployment manifest to use port 8080 or revert the configmap
```

## Troubleshooting

### HolmesGPT Not Connecting to GitHub

1. **Check Token Permissions**: Ensure your token has the correct scopes
2. **Verify Repository Access**: Make sure the token can access your repository
3. **Test Connectivity**: Run `holmes ask "list repository files"`

### Repository Not Found

1. **Check Repository Format**: Use `owner/repo` format (e.g., `myorg/k8s-configs`)
2. **Verify Token Access**: Ensure token has access to the repository
3. **Check Branch**: Verify the branch exists and is accessible

### Toolset Not Loading

1. **Refresh Toolsets**: Run `holmes toolset refresh`
2. **Check Configuration**: Verify `~/.holmes/config.yaml` syntax
3. **Restart HolmesGPT**: Stop and start the HolmesGPT service

## Security Considerations

- **Token Security**: Store tokens securely, never commit them to repositories
- **Scope Limitation**: Use minimal required token scopes
- **Token Rotation**: Regularly rotate personal access tokens
- **Private Repositories**: Ensure tokens for private repos have appropriate access

## Environment Variables Reference

| Variable | Description | Required |
|----------|-------------|----------|
| `GIT_REPO` | GitHub repository in `owner/repo` format | Yes |
| `GIT_CREDENTIALS` | GitHub Personal Access Token | Yes |
| `GIT_BRANCH` | Branch to analyze (defaults to `main`) | No |

## Configuration File Reference

```yaml
# ~/.holmes/config.yaml
toolsets:
  git:
    enabled: true  # Enable GitHub toolset
    config:
      git_repo: "owner/repo"      # Your repository
      git_credentials: "token"    # Your GitHub token
      git_branch: "main"          # Branch (optional, defaults to main)
```

## Support

For issues with:
- **GitHub Integration**: Check token permissions and repository access
- **HolmesGPT Connection**: Verify HolmesGPT is running and accessible
- **Bot Functionality**: Check bot logs and Slack app configuration

## Next Steps

1. Run the setup script: `./setup-github-integration.sh`
2. Test the integration with a question
3. Restart your Slack bot to use the enhanced features
4. Try debugging a pod with `/k8s-debug` command

The integration will provide much richer context for troubleshooting by leveraging your actual Flux repository configuration and history.