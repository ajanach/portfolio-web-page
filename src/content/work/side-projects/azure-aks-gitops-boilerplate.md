---
title: "Azure AKS GitOps Boilerplate with Terraform, Argo CD and GitLab CI/CD"
summary: "Engineered a production-ready Azure Kubernetes Service platform with Terraform, GitLab CI/CD, and Argo CD GitOps, delivering a multi-cluster boilerplate with WAF ingress, zero-secrets-in-Git via External Secrets Operator, SSO through Keycloak/Entra ID, IoT MQTT messaging, and a full observability stack on a hub-spoke network architecture."
date: "2026-04-20"
tags:
  - Side Projects
draft: false
featured:
    order: 1
    category: "Platform Engineering"
    title: "Azure AKS GitOps Platform"
    summary: "Production-ready AKS platform with GitOps delivery, layered security, and complete observability."
---


## Timeline & Info


| Start date | End date | Status | Associated with | Resources |
|---|---|---|---|---|
| 2024 | Present | Active | Personal side project | [GitHub](https://github.com/ajanach/azure-aks-gitops-boilerplate) |


## Overview


Engineered a production-ready **Azure Kubernetes Service** boilerplate that combines Terraform-provisioned hub-spoke networking with pull-based GitOps via **Argo CD**, delivering a fully reproducible platform deployable from a single `git push`.
Designed the architecture around seven independent security layers - from WAF OWASP 3.2 at the perimeter to Calico network policies and zero secrets in Git - while integrating managed data services (**Azure SQL**, **PostgreSQL**, **Redis**) through private endpoints.
Implemented centralized multi-cluster management with **Rancher**, external SSO via **Keycloak / Entra ID**, IoT MQTT messaging through an EMQX operator, and a complete observability stack with Prometheus, Grafana, and Loki backed by Azure Blob Storage.


## Architecture


The platform is organized across two provisioning domains and a management layer:


- **Hub VNet (optional shared firewall)**
  - Azure Firewall with DNAT rules and FQDN-based egress filtering
  - Hub to Spoke VNet peering
- **Spoke VNet - AKS cluster (Azure CNI + Calico, multi-zone)**
    - System node pool: Argo CD, Traefik, cert-manager, External Secrets Operator, EMQX Operator, Prometheus + Grafana + Loki
  - Workload node pool: EMQX Cluster, application deployments
  - Data services: Azure SQL, PostgreSQL Flexible Server, Azure Redis - all via private endpoints
- **Management Cluster**
  - Rancher for multi-cluster RBAC and developer access
  - GitLab Runners for CI/CD pipeline execution


### Platform Overview


```mermaid
%%{init: {"flowchart": {"minNodeWidth": 120, "nodeSpacing": 24, "rankSpacing": 26, "padding": 10}}}%%
flowchart LR
    USER["<b>User</b><br/>HTTPS :443"]
    IOT["<b>IoT device</b><br/>MQTTS :8883"]
    ADMIN["<b>Platform admin</b>"]
    KC["<b>Keycloak / Entra ID</b><br/>External SSO<br/>OIDC, SAML"]
    GIT["<b>Git repository</b><br/>infrastructure/<br/>hub-infrastructure/<br/>system/<br/>application/"]

    subgraph INGRESS["Azure ingress"]
        AGW["<b>Application Gateway</b><br/>Own subnet, public IP<br/>WAF v2, OWASP 3.2"]
        FW["<b>Azure Firewall</b><br/>Optional hub VNet, peered<br/>Public IP, DNAT<br/>Egress FQDN filter"]
    end

    RANCHER["<b>Rancher</b><br/>Management cluster<br/>Multi-cluster RBAC"]
    RUNNERS["<b>GitLab Runners</b><br/>Management cluster<br/>Gitleaks, Terraform"]

    subgraph SPOKE["Azure Spoke VNet - 10.1.0.0/16"]
        subgraph K8S["AKS - Azure CNI, Calico, multi-zone"]
            subgraph WRKPOOL["Workload node pool"]
                APPS["<b>Your applications</b>"]
                EMQX["<b>EMQX cluster</b><br/>MQTT broker"]
            end
            subgraph SYSPOOL["System node pool"]
                TFK["<b>Traefik</b><br/>Internal LB to EMQX"]
                OBS["<b>Observability</b><br/>Prometheus, Grafana<br/>Loki"]
                ARGO["<b>Argo CD</b><br/>App of Apps"]
                ESO["<b>External Secrets</b><br/>No secrets in Git"]
                CERTM["<b>cert-manager</b><br/><b>EMQX Operator</b>"]
            end
        end

        subgraph DATASVC["Private endpoints"]
            SQL[("<b>Azure SQL</b>")]
            PSQL[("<b>PostgreSQL</b><br/>Flexible Server")]
            REDIS[("<b>Azure Redis</b>")]
            STOR["<b>Storage Account</b><br/>Loki logs"]
            KV["<b>Key Vault</b><br/>Secrets"]
        end
    end

    USER --> AGW
    AGW -->|"L7"| APPS
    IOT --> FW
    FW -->|"L4"| TFK
    ADMIN --> RANCHER
    RANCHER -->|"manages"| K8S
    KC -->|"SSO"| RANCHER
    KC -->|"SSO"| OBS
    GIT -->|"CI/CD"| RUNNERS
    GIT -->|"GitOps"| ARGO
    APPS -->|"Private Link"| SQL
    APPS -->|"VNet"| PSQL
    APPS -->|"Private Link"| REDIS
    OBS -->|"logs"| STOR
    ESO -->|"reads"| KV

    classDef web stroke:#f59e0b,stroke-width:2px
    classDef mqtt stroke:#ec4899,stroke-width:2px
    classDef admin stroke:#8b5cf6,stroke-width:2px
    classDef gitops stroke:#0ea5e9,stroke-width:2px
    classDef data stroke:#22c55e,stroke-width:2px
    classDef platform stroke:#14b8a6,stroke-width:2px
    class USER,AGW,APPS web
    class IOT,FW,TFK,EMQX mqtt
    class ADMIN,RANCHER,KC admin
    class GIT,RUNNERS,ARGO gitops
    class SQL,PSQL,REDIS data
    class OBS,ESO,CERTM,STOR,KV platform
    linkStyle 0,1 stroke:#f59e0b,stroke-width:3px
    linkStyle 2,3 stroke:#ec4899,stroke-width:3px
    linkStyle 4,5,6,7 stroke:#8b5cf6,stroke-width:3px
    linkStyle 8,9 stroke:#0ea5e9,stroke-width:3px
    linkStyle 10,11,12 stroke:#22c55e,stroke-width:3px
    linkStyle 13,14 stroke:#14b8a6,stroke-width:3px
```

How to read the diagram, left to right:

- **Orange, web traffic:** users reach the applications over HTTPS through Application Gateway, where WAF v2 filters each request.
- **Pink, IoT traffic:** devices connect over MQTTS. Azure Firewall forwards them to Traefik, which routes to the EMQX broker.
- **Purple, administration and SSO:** admins manage the cluster through Rancher. Keycloak or Entra ID signs users in to Rancher and Grafana.
- **Blue, delivery:** GitLab Runners apply the Terraform code, and Argo CD pulls `system/` and `application/` from Git into the cluster.
- **Green, application data:** applications reach Azure SQL, PostgreSQL and Redis over private networking only.
- **Teal, platform data:** External Secrets reads from Key Vault, and Loki stores logs in the Storage Account.


### Traffic Flows


```mermaid
%%{init: {"flowchart": {"minNodeWidth": 170, "nodeSpacing": 24, "rankSpacing": 40, "padding": 12}}}%%
flowchart LR
    subgraph HTTPS["1. HTTPS - users open web apps, APIs and SSO"]
        A1["<b>User</b><br/>Browser / API client"]
        A2["<b>Application Gateway</b><br/>Public IP - TLS"]
        A3["<b>WAF v2</b><br/>OWASP 3.2"]
        A4["<b>App / Grafana</b><br/>AKS pods"]
        A1 -->|":443"| A2 --> A3 -->|"L7"| A4
    end

    subgraph MQTTS["2. MQTTS - IoT devices send messages"]
        B1["<b>IoT device</b><br/>MQTT client"]
        B2["<b>Azure Firewall</b><br/>Public IP - DNAT"]
        B3["<b>Traefik</b><br/>Internal LB"]
        B4["<b>EMQX</b><br/>MQTT broker"]
        B1 -->|":8883"| B2 -->|"L4"| B3 --> B4
    end

    subgraph DATA["3. Data - apps reach databases privately"]
        D1["<b>App pod</b><br/>AKS workload"]
        D2[("<b>Azure SQL</b> :1433")]
        D3[("<b>PostgreSQL</b> :5432")]
        D4[("<b>Redis</b> :6380")]
        D1 -->|"Private Link"| D2
        D1 -->|"VNet"| D3
        D1 -->|"Private Link"| D4
    end

    subgraph EGRESS["4. Egress - only allowed domains leave the cluster"]
        C1["<b>AKS pod</b><br/>Outbound call"]
        C2["<b>UDR</b><br/>Route to hub"]
        C3["<b>Azure Firewall</b><br/>FQDN filter"]
        C4["<b>Internet</b><br/>Allowed domains"]
        C1 --> C2 --> C3 --> C4
    end

    classDef https stroke:#f59e0b,stroke-width:2px
    classDef mqtts stroke:#ec4899,stroke-width:2px
    classDef data stroke:#22c55e,stroke-width:2px
    classDef egress stroke:#0ea5e9,stroke-width:2px
    class A1,A2,A3,A4 https
    class B1,B2,B3,B4 mqtts
    class D1,D2,D3,D4 data
    class C1,C2,C3,C4 egress
    linkStyle 0,1,2 stroke:#f59e0b,stroke-width:3px
    linkStyle 3,4,5 stroke:#ec4899,stroke-width:3px
    linkStyle 6,7,8 stroke:#22c55e,stroke-width:3px
    linkStyle 9,10,11 stroke:#0ea5e9,stroke-width:3px
```


## Implementation


### Infrastructure as Code


Provisioned the complete Azure networking topology with **Terraform** - Spoke VNet, subnets, NSG rules, Application Gateway WAF v2 with 10 security headers, AKS cluster with system and workload node pools, Key Vault with RBAC, private endpoints for all data services, and managed identities for workload authentication.
Structured the IaC into two independent Terraform roots (`hub-infrastructure/` and `infrastructure/`) to allow hub-spoke deployments to be adopted incrementally, keeping single-cluster setups simpler while enabling full enterprise network topology when needed.


### CI/CD Pipeline


Implemented a **GitLab CI/CD** pipeline with five ordered stages: `secret-detection` - `validate` - `plan` - `apply` (manual gate) - `destroy` (manual gate).
Integrated **Gitleaks** as the first pipeline stage to block secrets from reaching the Terraform plan, ensuring the repo remains safe to share and audit at any point in the lifecycle.


### GitOps with Argo CD


Deployed the **App of Apps pattern** where a single root Argo CD application bootstraps all 10 platform applications from the `system/argocd/applications/` directory.
This approach means every platform service - Traefik, cert-manager, External Secrets, monitoring, Loki, EMQX Operator - is self-managed through Git, with Argo CD continuously reconciling live cluster state against the repository.


### Secrets Management


Implemented **zero secrets in Git** by routing all sensitive values through **External Secrets Operator** backed by **Azure Key Vault**.
A `ClusterSecretStore` authenticates to Key Vault using a managed identity, and individual `ExternalSecret` resources in `system/` and `application/` pull values at runtime - covering storage keys, Grafana admin credentials, Git repository tokens, and application secrets.


### Networking & Ingress


Configured dual ingress paths:


- **HTTPS** - Application Gateway WAF v2 (AGIC) for L7 traffic with OWASP 3.2 Prevention mode and TLS termination
- **MQTTS** - Azure Firewall DNAT on port 8883 forwarding to Traefik internal load balancer, which routes to the EMQX cluster


cert-manager handles automated TLS lifecycle for both paths using ClusterIssuers targeting Let's Encrypt.


## System Components


| Layer | Components |
|---|---|
| Cloud perimeter | Application Gateway WAF v2, Azure Firewall (DNAT + FQDN egress) |
| IaC | Terraform (hub-infrastructure/, infrastructure/) |
| CI/CD | GitLab CI/CD, Gitleaks secret scanning |
| Kubernetes | AKS (multi-zone, auto-upgrade, Azure CNI, Calico) |
| GitOps | Argo CD (App of Apps), self-managed via Git |
| Ingress | AGIC (L7 HTTPS) + Traefik (L4 MQTTS) |
| TLS | cert-manager + Let's Encrypt |
| Secrets | External Secrets Operator + Azure Key Vault |
| Identity / SSO | Keycloak / Entra ID (OIDC for Grafana, Rancher) |
| Data services | Azure SQL, PostgreSQL Flexible Server, Azure Redis |
| Messaging | EMQX (via Kubernetes Operator) |
| Observability | Prometheus, Grafana, Alertmanager, Loki, Grafana Alloy |
| Cluster management | Rancher (multi-cluster RBAC) |


## Security Design


Implemented seven independent defense layers with centralized identity:


| Layer | Control |
|---|---|
| CI/CD pipeline | Gitleaks secret scanning, manual approval gates for apply and destroy |
| Network perimeter | Azure Firewall egress FQDN whitelisting + DNAT for IoT |
| WAF | OWASP 3.2 in Prevention mode + 10 security response headers |
| Network segmentation | NSG per subnet, VNet isolation, private endpoints for all databases |
| Pod networking | Calico network policies, Argo CD default-deny ingress |
| Secrets | Zero secrets in Git - ESO pulls from Key Vault at pod runtime |
| Identity | External Keycloak / Entra ID SSO, Rancher RBAC, Azure managed identities |


## Key Results


| Metric | Result |
|---|---|
| **Platform services** | 10 Argo CD-managed applications, all Synced / Healthy from Day 1 |
| **Security layers** | 7 independent defense layers from perimeter to pod |
| **Secrets posture** | Zero secrets stored in Git - all runtime-injected via ESO + Key Vault |
| **Rebuild time** | Full platform reproducible from `git push` through Terraform + Argo CD bootstrap |
| **Ingress coverage** | Dual-path ingress: L7 HTTPS WAF + L4 MQTTS for IoT workloads |
| **Observability** | Full metrics, alerting, and log aggregation stack deployed via GitOps |
| **IaC coverage** | 100% of infrastructure declared in Terraform - no manual portal configuration |


## Tech Stack


| Category | Technologies |
|---|---|
| Infrastructure as Code | Terraform >= 1.3.2, AzureRM provider ~> 4.56 |
| Cloud | Azure (AKS, VNet, Application Gateway, Firewall, Key Vault, Storage, SQL, Redis, PostgreSQL) |
| CI/CD | GitLab CI/CD, Gitleaks |
| Kubernetes | AKS (multi-zone, auto-upgrade, Azure CNI, Calico network policies) |
| GitOps | Argo CD (App of Apps pattern) |
| Cluster management | Rancher |
| Ingress & TLS | Application Gateway (AGIC), Traefik, cert-manager, Let's Encrypt |
| Secrets | External Secrets Operator, Azure Key Vault |
| Identity | Keycloak, Microsoft Entra ID, Azure Managed Identities |
| Messaging | EMQX (Kubernetes Operator) |
| Observability | Prometheus, Grafana, Alertmanager, Loki, Grafana Alloy |


## Skills Demonstrated


Infrastructure as Code, Azure Cloud Architecture, Kubernetes Platform Engineering, GitOps Design, CI/CD Pipeline Automation, Secret Management, Network Security, WAF Configuration, Multi-Cluster Management, Identity Federation, Observability Engineering, Declarative Configuration, Technical Documentation