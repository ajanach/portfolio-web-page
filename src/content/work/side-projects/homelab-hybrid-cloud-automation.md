---
title: "Hybrid Cloud Homelab Automation with OCI, WireGuard & Rootless Podman"
summary: "Architected a production-grade hybrid homelab that connects OCI Always Free ARM instances to an on-premise Windows 11 + WSL2 server through a WireGuard site-to-site VPN, deploying 22+ self-hosted services with Terraform, Ansible, Traefik, and rootless Podman at zero cloud cost."
date: "2026-04-18"
tags:
  - Side Projects
  - Home Lab
draft: false
featured:
    order: 2
    category: "Hybrid Infrastructure"
    title: "Hybrid Cloud Homelab"
    summary: "Reproducible OCI and on-prem platform running 22+ rootless services at zero cloud cost."
---

## Timeline & Info

| Start date | End date | Status | Associated with | Resources |
|---|---|---|---|---|
| 2025 | Present | Active | Personal side project | [GitHub](https://github.com/ajanach/homelab-hybrid-cloud-automation) |

## Overview

Architected a production-grade hybrid homelab that combines **Oracle Cloud Infrastructure** Always Free Tier with an on-premise Windows 11 + WSL2 Rocky Linux server through a **WireGuard** site-to-site VPN.
Implemented fully reproducible infrastructure provisioning with **Terraform** and idempotent service deployment with **Ansible**, enabling 22+ self-hosted services to run in rootless Podman containers behind Traefik.
Designed the platform around zero cloud cost, layered security, and operational resilience, including SSH bastion routing, OCI idle-reclamation prevention, automatic updates, and Cloudflare-protected external access.

## Architecture

The platform is split across two environments:

- **OCI Always Free Tier**
  - `oci-jmp` — Jump host with 1 OCPU and 4 GB RAM
  - `oci-srv` — Application server with 3 OCPU and 20 GB RAM
  - WireGuard server, SSH bastion, Fail2Ban, firewalld, and OCI keepalive automation
- **On-premise homelab**
  - MikroTik router as WireGuard peer and local DNS resolver
  - Windows 11 Pro host with WSL2 Rocky Linux 9
  - Rootless Podman containers managed through Ansible and systemd user services

Traffic flow is intentionally layered:

- Internal services are exposed locally through Traefik and local DNS
- Remote administration is routed through the OCI jump host over **WireGuard**
- External access for selected workloads is handled through **Cloudflare Zero Trust**, avoiding direct port forwarding to the home network

```mermaid
%%{init: {"flowchart": {"minNodeWidth": 100, "nodeSpacing": 24, "rankSpacing": 26, "padding": 10}}}%%
flowchart LR
    USER["<b>Remote user</b><br/>HTTPS"]
    FAMILY["<b>Home user</b><br/>LAN"]
    ADMIN["<b>Admin</b><br/>SSH key"]

    CF["<b>Cloudflare</b><br/>Zero Trust - WAF<br/>DDoS protection"]

    subgraph OCI["OCI Always Free - Terraform"]
        JMP["<b>oci-jmp - Jump host</b><br/>A1.Flex, 1 OCPU, 4 GB<br/>SSH bastion :44422<br/>WireGuard :51820<br/>Fail2Ban + firewalld"]
        SRV["<b>oci-srv - App server</b><br/>A1.Flex, 3 OCPU, 20 GB<br/>Application workloads<br/>SSH bastion :44422<br/>Fail2Ban + firewalld"]
    end

    subgraph HOME["On-Premise Network - 192.168.1.0/24"]
        CLOUDFLARED["<b>cloudflared</b><br/>Outbound tunnel,<br/>no open ports"]
        MIKROTIK["<b>MikroTik router</b><br/>Gateway 192.168.1.1<br/>WireGuard 10.8.0.2<br/>DNS *.example.com"]
        TRAEFIK["<b>Traefik</b><br/>Reverse proxy<br/>TLS :80 / :443"]
        HOST["<b>Homelab server</b><br/>192.168.1.100<br/>Windows 11 - SSH :22<br/>WSL2 Rocky - SSH :44422<br/>NVIDIA GPU to WSL2<br/>Deployed by Ansible"]

        subgraph SERVICES["Services - Rootless Podman"]
            HA["<b>Home Assistant</b> :8123<br/>Only internet-facing service"]

            subgraph MEDIA["Media automation"]
                direction TB
                OVERSEERR["<b>Overseerr</b><br/>User requests"]
                PROWLARR["<b>Prowlarr</b><br/>Indexers"]
                RS["<b>Radarr + Sonarr</b><br/>Movies + TV"]
                LIDARR["<b>Lidarr</b><br/>Music"]
                QBIT["<b>qBittorrent</b><br/>Downloads"]
                EXTRA["<b>Autobrr, Cross-seed</b><br/><b>Bazarr</b> - subtitles"]
                OVERSEERR -->|"request"| RS
                PROWLARR -->|"search"| RS
                PROWLARR -->|"search"| LIDARR
                RS -->|"grab"| QBIT
                LIDARR ~~~ EXTRA
            end

            subgraph STREAMING["Streaming"]
                direction TB
                THREADFIN["<b>Threadfin</b> :34400<br/>IPTV proxy"]
                JELLYFIN["<b>Jellyfin</b> :8096<br/>GPU transcoding"]
                PLEX["<b>Plex</b> :32400<br/>Media server"]
                THREADFIN -->|"IPTV / EPG"| JELLYFIN
            end

            OPS["<b>Management and monitoring</b><br/>Homepage - dashboard, Dozzle - logs<br/>Tautulli - stats, Tdarr - transcode<br/>Wizarr - invites, Flaresolverr"]
        end
    end

    USER --> CF
    CF -->|"tunnel"| CLOUDFLARED
    CLOUDFLARED --> HA
    FAMILY ---> MIKROTIK
    MIKROTIK --> TRAEFIK
    TRAEFIK --> SERVICES
    ADMIN --> JMP
    JMP -->|"VPN<br/>10.8.0.0/24"| MIKROTIK
    MIKROTIK --> HOST

    classDef public stroke:#f59e0b,stroke-width:2px
    classDef local stroke:#0ea5e9,stroke-width:2px
    classDef admin stroke:#8b5cf6,stroke-width:2px
    classDef media stroke:#22c55e,stroke-width:2px
    class USER,CF,CLOUDFLARED,HA public
    class FAMILY,MIKROTIK,TRAEFIK local
    class ADMIN,JMP,HOST admin
    class OVERSEERR,PROWLARR,RS,LIDARR,QBIT media
    linkStyle 0,1,2,3 stroke:#22c55e,stroke-width:3px
    linkStyle 5 stroke:#ec4899,stroke-width:3px
    linkStyle 6,7,8 stroke:#f59e0b,stroke-width:3px
    linkStyle 9,10,11 stroke:#0ea5e9,stroke-width:3px
    linkStyle 12,13,14 stroke:#8b5cf6,stroke-width:3px
```

How to read the diagram, left to right:

- **Orange, public access:** a remote user reaches Home Assistant through Cloudflare. The tunnel is opened from inside, so the router needs no inbound ports.
- **Blue, local access:** at home, MikroTik DNS resolves service names to the homelab server, where Traefik terminates TLS and routes to each service.
- **Purple, administration:** SSH goes to the OCI jump host first, then over WireGuard to the homelab server.
- **Green, media automation:** Overseerr takes a request, Radarr or Sonarr finds a release through the Prowlarr indexers, and qBittorrent downloads it.
- **Pink, live TV:** Threadfin feeds IPTV channels and the program guide to Jellyfin.

## Implementation

### Infrastructure as Code

Provisioned OCI networking and ARM compute resources with **Terraform**, including VCN, subnetting, security lists, instance definitions, and output values for downstream automation.
Allocated Free Tier resources strategically between a lightweight jump host and a larger application host to maximize utility while staying inside OCI limits.

### Configuration Management

Implemented two Ansible layers:

- **`oci-ansible/`** for cloud VM hardening, WireGuard configuration, Fail2Ban, firewalld, SSH key-only access, and idle-prevention keepalive timers
- **`local-ansible/`** for WSL2 host preparation, Podman networking, Traefik, Homepage, cloudflared, Windows automation, and media stack deployment

This structure keeps cloud infrastructure and on-premise services separated while preserving end-to-end reproducibility.

### Container Platform

Deployed the workload stack with **rootless Podman** and systemd user services instead of a root-owned Docker daemon.
This reduced container privilege exposure, improved service lifecycle management, and aligned the homelab with stronger Linux security practices.

### Networking & Access

Established a **WireGuard** tunnel between OCI and a MikroTik router to route access securely into the home LAN.
Used the OCI jump host as an SSH bastion, allowing remote administration of WSL2 and on-premise services without exposing the home server directly to the public internet.

## System Components

| Layer | Components |
|---|---|
| Cloud edge | OCI Ampere A1 instances, WireGuard server, SSH bastion, firewalld, Fail2Ban |
| Network | WireGuard site-to-site VPN, MikroTik routing, local DNS |
| Runtime | WSL2 Rocky Linux 9, rootless Podman, systemd user services |
| Reverse proxy | Traefik |
| External access | Cloudflare Zero Trust / cloudflared |
| Automation | Terraform, Ansible, Task Scheduler, dnf-automatic |

## Services Deployed

The platform runs 22+ services across media automation, monitoring, and home automation use cases.

| Category | Services |
|---|---|
| Media & streaming | Jellyfin, Plex, Threadfin |
| Arr stack | Radarr, Sonarr, Lidarr, Prowlarr, Bazarr |
| Downloads & automation | Overseerr, qBittorrent, Autobrr, Cross-seed, Unpackerr, Recyclarr |
| Operations & visibility | Tautulli, Tdarr, Wizarr, Dozzle, Flaresolverr, Homepage |

Home Assistant with HACS runs as the only externally accessible service, exposed through a **Cloudflare Zero Trust** tunnel — no inbound ports, no public IP. This is the sole workload with external access by design.

## Security Design

Implemented a layered security model with the following controls:

- SSH key-only authentication
- Non-standard SSH port configuration
- Fail2Ban with automated ban rules
- firewalld on Linux hosts and OCI security lists at the cloud layer
- **Rootless Podman** to avoid root daemon exposure
- **Cloudflare Zero Trust** for external access without opening inbound router ports
- Automatic package updates via dnf-automatic

## Key Results

| Metric | Result |
|---|---|
| **Cloud cost** | $0/month — fully within OCI Always Free Tier |
| **Services deployed** | 22+ containers across media, monitoring, and home automation |
| **Remote access** | Secure administration from anywhere via WireGuard + SSH bastion |
| **GPU transcoding** | NVIDIA NVENC hardware acceleration for Jellyfin in WSL2 |
| **Rebuild time** | Full stack reproducible through Terraform + Ansible pipelines |
| **Security layers** | 3 layers — OCI Security Lists, firewalld, Fail2Ban + rootless Podman |

## Tech Stack

| Category | Technologies |
|---|---|
| Infrastructure as Code | Terraform, Ansible |
| Cloud | Oracle Cloud Infrastructure (Always Free Tier) |
| Operating Systems | Oracle Linux 9, Rocky Linux 9 on WSL2, Windows 11 Pro |
| Containers | Podman, Podman Compose, systemd user services |
| Networking | WireGuard, MikroTik, Traefik, Cloudflare Tunnel |
| Security | Fail2Ban, firewalld, SSH hardening |
| Automation | Task Scheduler, dnf-automatic |
| Media & services | Jellyfin, Plex, Home Assistant, Arr stack, Homepage |

## Skills Demonstrated

Infrastructure as Code, Hybrid Cloud Architecture, Linux Administration, Container Orchestration, Reverse Proxy Design, VPN Networking, Edge Security, Automation Engineering, Self-Hosting, Systems Integration, Technical Documentation
