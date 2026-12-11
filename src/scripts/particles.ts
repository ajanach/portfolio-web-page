import {
  tsParticles,
  type Container,
  type IContainerPlugin,
  type IPlugin,
  type ISourceOptions,
  type Particle,
} from "@tsparticles/engine"
import { loadBasic } from "@tsparticles/basic"
import { loadInteractivityPlugin } from "@tsparticles/plugin-interactivity"
import { loadExternalGrabInteraction } from "@tsparticles/interaction-external-grab"
import { loadExternalParallaxInteraction } from "@tsparticles/interaction-external-parallax"
import { loadExternalPushInteraction } from "@tsparticles/interaction-external-push"
import { loadExternalSlowInteraction } from "@tsparticles/interaction-external-slow"
import { loadParticlesLinksInteraction } from "@tsparticles/interaction-particles-links"
import { loadResponsivePlugin } from "@tsparticles/plugin-responsive"

const options: ISourceOptions = {
  fpsLimit: 120,
  detectRetina: true,
  resize: { enable: true },
  interactivity: {
    detectsOn: "window",
    events: {
      onClick: { enable: true, mode: "push" },
      onHover: { enable: true, mode: ["grab", "slow", "parallax"] },
    },
    modes: {
      grab: { distance: 250, links: { opacity: 0.8 } },
      slow: { factor: 3, radius: 200 },
      push: { quantity: 1 },
      parallax: { force: 30, smooth: 15 },
    },
  },
  particles: {
    color: { value: "#ffffff" },
    links: {
      color: "#ffffff",
      distance: 150,
      enable: true,
      opacity: 0.4,
      width: 1,
    },
    move: {
      enable: true,
      speed: 0.4,
      direction: "none",
      outModes: { default: "out" },
      random: false,
      straight: false,
    },
    number: {
      // Equivalent of the v2 `area: 800` setting (v2 used 1080 as the implicit factor).
      density: { enable: true, width: 800, height: 1080 },
      value: 80,
      limit: { value: 300 },
    },
    opacity: { value: { min: 0.3, max: 0.7 } },
    size: { value: { min: 1, max: 4 } },
  },
  responsive: [
    {
      maxWidth: 768,
      options: {
        interactivity: { events: { onHover: { enable: false } } },
        particles: { number: { value: 40, limit: { value: 60 } } },
      },
    },
  ],
}

type LinkedParticle = Particle & {
  links?: { destination: Particle }[]
  retina: Particle["retina"] & { linksDistance?: number }
}

// tsParticles v4 computes a particle's links before later particles in the same frame
// wrap across the canvas edge (outModes "out"). With parallax offsets the wrapped
// particle still passes the bounds check, so the stale link is drawn across the whole
// screen. This runs after all positions are final and drops links that became too long.
class StaleLinksGuardPlugin implements IPlugin {
  readonly id = "staleLinksGuard"

  async getPlugin(container: Container): Promise<IContainerPlugin> {
    return {
      draw: () => {
        for (const particle of container.particles.filter(() => true) as LinkedParticle[]) {
          const maxDistance = particle.retina.linksDistance
          if (!particle.links?.length || !maxDistance) continue
          const origin = particle.getPosition()
          particle.links = particle.links.filter(({ destination }) => {
            const target = destination.getPosition()
            return Math.hypot(target.x - origin.x, target.y - origin.y) <= maxDistance
          })
        }
      },
    }
  }

  loadOptions() {}

  needsPlugin() {
    return true
  }
}

async function initParticles() {
  if (!document.getElementById("tsparticles")) return
  await loadBasic(tsParticles)
  await loadInteractivityPlugin(tsParticles)
  await Promise.all([
    loadExternalGrabInteraction(tsParticles),
    loadExternalParallaxInteraction(tsParticles),
    loadExternalPushInteraction(tsParticles),
    loadExternalSlowInteraction(tsParticles),
    loadParticlesLinksInteraction(tsParticles),
    loadResponsivePlugin(tsParticles),
    tsParticles.pluginManager.register((engine) => {
      engine.pluginManager.addPlugin(new StaleLinksGuardPlugin())
    }),
  ])
  await tsParticles.load({ id: "tsparticles", options })
  // Reveal the page content once the first particle frame is on screen.
  requestAnimationFrame(() => document.documentElement.classList.add("particles-ready"))
}

void initParticles()
