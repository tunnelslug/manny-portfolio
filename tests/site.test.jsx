import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { render, screen, within, waitFor, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from '../src/App.jsx'
import BioPage from '../src/pages/BioPage.jsx'
import { resetAudit } from '../src/lib/audit.js'
import { capabilities, projects, planLines, fabricNodes, fabricDefaultReadout, fabricCompactReadout, planAriaLabel, contactEmail, contactMailto, sectionCopy, oktaTerraformRepo } from '../src/content/portfolio.js'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const repoFile = (rel) => readFileSync(path.join(repoRoot, rel), 'utf8')
const metaContent = (html, attr, name) => {
  const m = html.match(new RegExp(`<meta ${attr}="${name}" content="([^"]*)"`))
  return m ? m[1] : null
}

describe('workforce identity positioning', () => {
  it('hero lede names workforce identity, SCIM, Terraform, and Okta, and no agent pitch', () => {
    const { container } = render(<App />)
    const lede = container.querySelector('.hero-lede').textContent
    expect(lede).toMatch(/workforce identity/i)
    expect(lede).toMatch(/SCIM/)
    expect(lede).toMatch(/Terraform/)
    expect(lede).toMatch(/Okta/)
    expect(lede).not.toMatch(/Okta-first|MCP|agents/i)
  })

  it('index.html description and og:description lead with workforce identity and SCIM', () => {
    const html = repoFile('index.html')
    const description = metaContent(html, 'name', 'description')
    const ogDescription = metaContent(html, 'property', 'og:description')
    for (const text of [description, ogDescription]) {
      expect(text).toMatch(/workforce identity/i)
      expect(text).toContain('SCIM')
    }
    expect(metaContent(html, 'property', 'og:image:alt')).not.toContain('AI')
  })

  it('capabilities intro claims the infra core and reaches SaaS through Okta', () => {
    const { lede } = sectionCopy.capabilities
    expect(lede).toMatch(/^I own Okta, Google Workspace, and Google Cloud/)
    expect(lede).toMatch(/SaaS apps behind Okta: Slack, Atlassian/)
  })

  it('capabilities carry the owner-confirmed platform, hardening, and response work', () => {
    const byTitle = Object.fromEntries(capabilities.map((c) => [c.title, c]))
    const okta = byTitle['Identity platform (Okta)']
    expect(okta.desc).toMatch(/^Lead owner of the tenant, setting direction with Security: the roadmap/)
    expect(okta.tools).toEqual(expect.arrayContaining(['AWS', 'GitHub']))
    expect(byTitle['Identity governance & audit'].desc).toMatch(/access requests with approvals/)

    const sec = byTitle['Access security & response']
    expect(sec.state).toBe('operating')
    expect(sec.desc).toMatch(/Phishing-resistant MFA and device trust/)
    expect(sec.desc).toMatch(/escalation point: on call/)
    expect(capabilities.indexOf(sec)).toBe(2)

    const copy = capabilities.map((c) => `${c.title} ${c.desc} ${c.tools.join(' ')}`).join(' ')
    expect(copy).not.toMatch(/Webflow|Vercel|[\u2013\u2014]/)
  })
})

describe('nothing leaves the browser', () => {
  const headerValue = (key) => {
    const config = JSON.parse(repoFile('vercel.json'))
    return config.headers.find((h) => h.source === '/(.*)').headers.find((h) => h.key === key).value
  }

  it('ships no analytics or beacon packages', () => {
    const deps = Object.keys(JSON.parse(repoFile('package.json')).dependencies)
    expect(deps.filter((d) => /analytics|insights|tag-?manager|segment|posthog|plausible/i.test(d))).toEqual([])
  })

  it('CSP allows no third-party origin and connects only to self', () => {
    const csp = headerValue('Content-Security-Policy')
    expect(csp).not.toMatch(/https?:\/\//)
    expect(csp).toMatch(/connect-src 'self';/)
    expect(csp).toMatch(/frame-ancestors 'none'/)
  })

  it('Permissions-Policy drops the dead FLoC key and denies the Topics API', () => {
    const pp = headerValue('Permissions-Policy')
    expect(pp).not.toContain('interest-cohort')
    expect(pp).toContain('browsing-topics=()')
  })
})

describe('security.txt', () => {
  const txt = repoFile('public/.well-known/security.txt')
  const field = (name) => txt.match(new RegExp(`^${name}: (.+)$`, 'm'))?.[1]

  it('names the public inbox and its canonical URL', () => {
    expect(field('Contact')).toBe(contactMailto)
    expect(field('Canonical')).toBe('https://www.mannyflo.com/.well-known/security.txt')
  })

  // RFC 9116: Expires is required and should be under a year out. This
  // fails once the date passes, on purpose: that is the renewal reminder.
  it('has an Expires date in the future and under a year out', () => {
    const expires = new Date(field('Expires'))
    const now = new Date()
    expect(expires.getTime()).toBeGreaterThan(now.getTime())
    expect(expires.getTime() - now.getTime()).toBeLessThanOrEqual(366 * 24 * 3600 * 1000)
  })
})

describe('Okta as Terraform repo', () => {
  it('is linked from the Okta capability row and the case study, same URL', () => {
    const { container } = render(<App />)
    const okta = [...container.querySelectorAll('.cap-row')].find((r) => r.textContent.includes('Identity platform (Okta)'))
    const link = within(okta).getByRole('link', { name: oktaTerraformRepo.label })
    expect(link).toHaveAttribute('href', oktaTerraformRepo.href)
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    expect(projects[0].proof.link).toBe(oktaTerraformRepo)
    expect(capabilities.filter((c) => c.repo)).toHaveLength(1)
  })
})

describe('resume kept out of search', () => {
  it('robots.txt disallows /resume.pdf', () => {
    const lines = repoFile('public/robots.txt').split('\n')
    expect(lines).toContain('Disallow: /resume.pdf')
  })

  it('vercel.json sends X-Robots-Tag noindex on /resume.pdf', () => {
    const config = JSON.parse(repoFile('vercel.json'))
    const entry = config.headers.find((h) => h.source === '/resume.pdf')
    const tag = entry.headers.find((h) => h.key === 'X-Robots-Tag')
    expect(tag.value).toContain('noindex')
  })
})

describe('static asset caching', () => {
  const cacheFor = (source) => {
    const config = JSON.parse(repoFile('vercel.json'))
    const entry = config.headers.find((h) => h.source === source)
    return entry?.headers.find((h) => h.key === 'Cache-Control')?.value
  }

  it('caches self-hosted fonts for a year', () => {
    expect(cacheFor('/fonts/(.*)')).toBe('public, max-age=31536000, immutable')
  })

  // Portrait filenames carry no content hash, so they must stay revalidatable.
  it('caches portraits briefly and never as immutable', () => {
    const value = cacheFor('/(.*).webp')
    expect(value).toMatch(/max-age=86400/)
    expect(value).toMatch(/stale-while-revalidate=/)
    expect(value).not.toMatch(/immutable/)
  })

  // The prerendered dist/bio/index.html wins over this, but the rewrite keeps
  // /bio alive if the prerender step ever stops writing that file.
  it('keeps the /bio rewrite as a fallback', () => {
    const config = JSON.parse(repoFile('vercel.json'))
    expect(config.rewrites).toContainEqual({ source: '/bio', destination: '/index.html' })
  })
})

describe('AI platform identity', () => {
  it('uses that phrase everywhere, not tooling governance or AI agents', () => {
    const ai = capabilities.find((c) => /AI/i.test(c.title))
    expect(ai.title).toBe('AI platform identity')
    expect(ai.desc).toMatch(/Identity, not model safety/)
    expect(planLines.some((l) => l.text.includes('+ ai_platform.identity[4]'))).toBe(true)
    expect(planAriaLabel).toMatch(/identity for four AI platforms/)
    const node = fabricNodes.find((n) => n.id === 'platforms')
    expect(node.label).toBe('ai platforms')
    expect(node.sub).toBe('accounts · scoped')
  })
})

describe('public contact', () => {
  it('is the Gmail on LinkedIn and the resume, not flores.network', () => {
    expect(contactEmail).toBe('mannyflores1193@gmail.com')
    expect(contactMailto).toBe('mailto:mannyflores1193@gmail.com')
  })

  it('hero Get in Touch and /bio Email both open that inbox', () => {
    const { unmount } = render(<App />)
    const heroMail = screen.getAllByRole('link', { name: /get in touch/i })[0]
    expect(heroMail).toHaveAttribute('href', contactMailto)
    unmount()

    render(<BioPage />)
    expect(screen.getByRole('link', { name: /mannyflores1193@gmail\.com/i })).toHaveAttribute('href', contactMailto)
  })
})

describe('/bio', () => {
  it('is husband and dad, with the current link set', () => {
    const { container } = render(<BioPage />)
    expect(container.querySelector('.bio-role')).toHaveTextContent(/^Engineer · Runner · Husband · Dad · SF Bay Area$/)
    expect(screen.getByRole('link', { name: /@luciddoomscroll/i })).toHaveAttribute('href', 'https://instagram.com/luciddoomscroll')
    expect(screen.getByRole('link', { name: /@Mannyflo/i })).toHaveAttribute('href', 'https://x.com/Mannyflo')
    expect(screen.queryByRole('link', { name: /GitHub/i })).not.toBeInTheDocument()
    expect(screen.queryByText(/Soon-to-be/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/@mannyrunning/i)).not.toBeInTheDocument()
  })

  it('has one main landmark holding the name and every link', () => {
    render(<BioPage />)
    const main = screen.getByRole('main')
    expect(main).toHaveAttribute('id', 'main')
    expect(within(main).getByRole('heading', { level: 1, name: 'Manny Flores' })).toBeInTheDocument()
    expect(within(main).getAllByRole('link')).toHaveLength(screen.getAllByRole('link').length)
  })

  it('has no registry or shower photos, and keeps the agreed link order', () => {
    render(<BioPage />)
    expect(screen.queryByRole('link', { name: /Baby Registry/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /@kylo_renders/i })).not.toBeInTheDocument()

    const hrefs = screen.getAllByRole('link').map((a) => a.getAttribute('href'))
    expect(hrefs).toEqual([
      'https://mannyflo.com',
      'https://mannyandcelesti.com',
      'https://instagram.com/luciddoomscroll',
      'https://x.com/Mannyflo',
      'https://www.linkedin.com/in/mannyflores11/',
      contactMailto,
    ])
  })
})

describe('content', () => {
  it('renders every capability, case study, and plan line', () => {
    render(<App />)
    for (const row of capabilities) expect(screen.getByText(row.title)).toBeInTheDocument()
    for (const p of projects) expect(screen.getByText(p.title)).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /career summary formatted as a terraform plan/i })).toBeInTheDocument()
  })

  it('every capability carries tools and every case study carries proof', () => {
    for (const row of capabilities) {
      expect(row.title.length).toBeGreaterThan(0)
      expect(row.desc.length).toBeGreaterThan(0)
      expect(row.tools.length).toBeGreaterThan(0)
    }
    for (const p of projects) {
      expect(p.proof.kind.length).toBeGreaterThan(0)
      expect(p.proof.lines.length).toBeGreaterThan(0)
      for (const line of p.proof.lines) expect(line).toHaveLength(2)
    }
    for (const n of fabricNodes) expect(n.detail.length).toBeGreaterThan(0)
  })

  it('links the one public artifact and nothing else', () => {
    render(<App />)
    const links = screen.getAllByRole('link').filter(a => a.className.includes('case-proof-link'))
    expect(links).toHaveLength(1)
    expect(links[0]).toHaveAttribute('href', 'https://github.com/tunnelslug/okta-terraform-foundation')
  })
})

describe('plan diff integrity', () => {
  it('summary line counts match the add / change / destroy lines', () => {
    const count = (t) => planLines.filter(l => l.type === t).length
    const out = planLines.find(l => l.type === 'out')
    expect(out.text).toBe(`Plan: ${count('add')} to add, ${count('chg')} to change, ${count('del')} to destroy.`)
  })

  it('role change uses the resume titles word for word', () => {
    const role = planLines.find((l) => l.text.startsWith('~ role'))
    expect(role.text).toContain('"Senior Systems & Network Administrator" -> "Senior Systems Engineer, Corporate Systems Lead"')
  })

  it('keeps the acquisition count and leaves the company names to the resume', () => {
    const line = planLines.find((l) => l.text.startsWith('+ okta_tenant.acquisitions[6]'))
    expect(line.text).toMatch(/# named on the resume$/)
  })
})

/* Text tokens checked against both surfaces they sit on, straight from
   tokens.css. jsdom does not compute CSS, so the math lives here:
   OKLCH -> linear sRGB -> WCAG relative luminance. */
const tokenBlock = (css, opener) => {
  const start = css.indexOf(opener)
  return css.slice(start, css.indexOf('}', start))
}
const oklchToken = (block, name) => {
  const m = block.match(new RegExp(`--${name}:\\s*oklch\\(([\\d.]+)%\\s+([\\d.]+)\\s+([\\d.]+)\\)`))
  if (!m) throw new Error(`token ${name} not found`)
  return [Number(m[1]) / 100, Number(m[2]), Number(m[3])]
}
const luminance = ([L, C, h]) => {
  const a = C * Math.cos((h * Math.PI) / 180)
  const b = C * Math.sin((h * Math.PI) / 180)
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  const clamp = (v) => Math.min(1, Math.max(0, v))
  const r = clamp(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s)
  const g = clamp(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s)
  const bl = clamp(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)
  return 0.2126 * r + 0.7152 * g + 0.0722 * bl
}
const contrast = (x, y) => {
  const [hi, lo] = [luminance(x), luminance(y)].sort((p, q) => q - p)
  return (hi + 0.05) / (lo + 0.05)
}

describe('contrast tokens (WCAG 2.1 AA)', () => {
  const css = repoFile('src/styles/tokens.css')
  const themes = { light: tokenBlock(css, ':root {'), dark: tokenBlock(css, '.dark, :root.dark {') }

  for (const [theme, block] of Object.entries(themes)) {
    for (const surface of ['color-bg', 'color-bg-2']) {
      for (const text of ['color-text', 'color-text-muted', 'color-text-subtle', 'color-accent']) {
        it(`${theme}: ${text} on ${surface} clears 4.5:1`, () => {
          expect(contrast(oklchToken(block, text), oklchToken(block, surface))).toBeGreaterThanOrEqual(4.5)
        })
      }
    }
  }

  it('plan comments are not dimmed below their line color', () => {
    const rule = repoFile('src/styles/app.css').match(/\.plan-comment \{([^}]*)\}/)[1]
    const opacity = rule.match(/opacity:\s*([\d.]+)/)
    expect(opacity ? Number(opacity[1]) : 1).toBe(1)
  })
})

describe('session audit log', () => {
  beforeEach(() => {
    localStorage.clear()
    resetAudit()
  })

  it('issues a read-only session on load and exposes the count in the masthead', () => {
    render(<App />)
    const toggle = screen.getByRole('button', { name: /access logged/i })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(toggle.textContent).toMatch(/· 1$/)
  })

  it('opens the panel and records the session and a resume open', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getAllByRole('button', { name: /^resume$/i })[0])
    // The dialog loads lazily: Escape before it mounts would close nothing.
    await screen.findByRole('dialog')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /access logged/i }))

    const list = screen.getByRole('list', { name: /session events/i })
    const rows = within(list).getAllByRole('listitem')
    expect(rows[0]).toHaveTextContent('session.issued')
    expect(rows[0]).toHaveTextContent('read-only · this tab')
    expect(rows.some(r => r.textContent.includes('resume.opened'))).toBe(true)
  })

  it('closes on Escape', async () => {
    const user = userEvent.setup()
    render(<App />)
    const toggle = screen.getByRole('button', { name: /access logged/i })
    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await user.keyboard('{Escape}')
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
  })
})

describe('audit log export', () => {
  beforeEach(() => {
    localStorage.clear()
    resetAudit()
  })

  it('downloads the session as JSON, with the export itself as the last event', async () => {
    const user = userEvent.setup()
    const blobs = []
    const clicked = []
    const { createObjectURL, revokeObjectURL } = URL
    URL.createObjectURL = vi.fn((blob) => { blobs.push(blob); return 'blob:session' })
    URL.revokeObjectURL = vi.fn()
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () {
      clicked.push(this)
    })
    try {
      render(<App />)
      await user.click(screen.getByRole('button', { name: /access logged/i }))
      await user.click(screen.getByRole('button', { name: /export \.json/i }))

      expect(clicked).toHaveLength(1)
      expect(clicked[0].download).toMatch(/^mannyflo-session-\d{8}-\d{6}\.json$/)
      expect(clicked[0].getAttribute('href')).toBe('blob:session')

      const file = JSON.parse(await blobs[0].text())
      expect(file.source).toBe('mannyflo.com')
      expect(file.scope).toMatch(/nothing was sent to a server/)
      const actions = file.events.map((e) => e.action)
      expect(actions[0]).toBe('session.issued')
      expect(actions.at(-1)).toBe('log.exported')
      expect(file.events.at(-1).detail).toBe(clicked[0].download)
      expect(() => new Date(file.events[0].at).toISOString()).not.toThrow()
    } finally {
      clickSpy.mockRestore()
      URL.createObjectURL = createObjectURL
      URL.revokeObjectURL = revokeObjectURL
    }
  })
})

describe('copy email', () => {
  beforeEach(() => {
    localStorage.clear()
    resetAudit()
  })

  it('copies the address, announces it, and logs contact.copied', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: /copy email address/i }))

    expect(await navigator.clipboard.readText()).toBe(contactEmail)
    expect(await screen.findByText(`Copied ${contactEmail}`)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /access logged/i }))
    const rows = within(screen.getByRole('list', { name: /session events/i })).getAllByRole('listitem')
    expect(rows.some((r) => r.textContent.includes('contact.copied'))).toBe(true)
  })

  it('keeps Get in Touch as a mailto link', () => {
    render(<App />)
    expect(screen.getAllByRole('link', { name: /get in touch/i })[0]).toHaveAttribute('href', contactMailto)
  })
})

describe('print', () => {
  it('carries contact details as text for paper copies', () => {
    const { container } = render(<App />)
    const line = container.querySelector('.print-only.print-contact')
    expect(line).not.toBeNull()
    expect(line).toHaveTextContent(contactEmail)
    expect(line).toHaveTextContent('linkedin.com/in/mannyflores11')
    expect(line).toHaveTextContent('github.com/tunnelslug')
  })
})

describe('access fabric', () => {
  beforeEach(() => {
    localStorage.clear()
    resetAudit()
  })

  it('renders one focusable node per system in scope, plus the portrait', () => {
    const { container } = render(<App />)
    const nodes = screen.getAllByRole('button', { pressed: false }).filter(b => b.classList.contains('ig-node'))
    expect(nodes).toHaveLength(fabricNodes.length)
    const fabric = container.querySelector('.hero-fabric')
    expect(within(fabric).getByAltText(/portrait of manny flores/i)).toBeInTheDocument()
  })

  it('ships the phone portrait in the markup so the layout is right before hydration', () => {
    const { container } = render(<App />)
    const portrait = container.querySelector('.hero-id img.hero-portrait')
    expect(portrait).not.toBeNull()
    expect(portrait).toHaveAttribute('src', '/portrait-152.webp')
  })

  it('pins a node on click and shows its brief in the readout', async () => {
    const user = userEvent.setup()
    const { container } = render(<App />)
    const okta = screen.getByRole('button', { name: /^okta,/i })
    await user.click(okta)
    expect(okta).toHaveAttribute('aria-pressed', 'true')
    const shown = container.querySelector('.ig-readouts .ig-readout.is-shown')
    expect(shown.textContent).toContain(fabricNodes[0].detail)
  })

  // Mirrors axe's label-content-name-mismatch (WCAG 2.5.3 Label in Name):
  // the words a sighted user reads on a node appear, in order, in its name.
  it('names each node by its visible label and describes it with its brief', () => {
    const { container } = render(<App />)
    const words = (s) => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean)
    const nodes = [...container.querySelectorAll('.ig-node')]
    expect(nodes).toHaveLength(fabricNodes.length)
    nodes.forEach((node, i) => {
      const n = fabricNodes[i]
      expect(node).toHaveAccessibleName(`${n.label}, ${n.sub}`)
      expect(words(node.textContent)).toEqual(words(`${n.label}, ${n.sub}`))
      expect(node).toHaveAccessibleDescription(n.detail)
    })
  })

  it('keeps the desktop idle hint as hover or click', () => {
    const { container } = render(<App />)
    expect(fabricDefaultReadout).toBe('systems in scope · hover or click one')
    expect(container.querySelector('.ig-readouts .ig-readout.is-shown').textContent).toBe(fabricDefaultReadout)
  })
})

describe('compact systems strip (phones)', () => {
  beforeEach(() => {
    localStorage.clear()
    resetAudit()
  })

  const strip = (container) => container.querySelector('.hero-systems')
  const chips = (container) => within(strip(container)).getAllByRole('button')
  const shownReadout = (container) =>
    strip(container).querySelector('.hero-systems-readout.is-shown').textContent

  it('ships in the markup, one button per system in scope, in fabric order', () => {
    const { container } = render(<App />)
    expect(screen.getByRole('group', { name: 'Systems in scope' })).toBe(strip(container))
    const buttons = chips(container)
    expect(buttons.map(b => b.textContent)).toEqual(fabricNodes.map(n => n.label))
    for (const b of buttons) {
      expect(b.tagName).toBe('BUTTON')
      expect(b).toHaveAttribute('type', 'button')
      expect(b).toHaveAttribute('aria-pressed', 'false')
    }
  })

  it('idles on the tap hint, not the desktop hover hint', () => {
    const { container } = render(<App />)
    expect(fabricCompactReadout).toBe('systems in scope · tap one')
    expect(shownReadout(container)).toBe(fabricCompactReadout)
    expect(strip(container).textContent).not.toContain(fabricDefaultReadout)
  })

  it('pins with Enter, unpins with Space, and Tab walks the row', async () => {
    const user = userEvent.setup()
    const { container } = render(<App />)
    const [first, second] = chips(container)

    first.focus()
    await user.keyboard('{Enter}')
    expect(first).toHaveAttribute('aria-pressed', 'true')
    expect(shownReadout(container)).toBe(fabricNodes[0].detail)

    await user.keyboard(' ')
    expect(first).toHaveAttribute('aria-pressed', 'false')
    expect(shownReadout(container)).toBe(fabricCompactReadout)

    await user.tab()
    expect(second).toHaveFocus()
    await user.keyboard(' ')
    expect(second).toHaveAttribute('aria-pressed', 'true')
    expect(first).toHaveAttribute('aria-pressed', 'false')
    expect(shownReadout(container)).toBe(fabricNodes[1].detail)
  })

  it('records graph.inspected in the session audit log, like the desktop nodes', async () => {
    const user = userEvent.setup()
    const { container } = render(<App />)
    await user.click(chips(container)[1])
    await user.click(screen.getByRole('button', { name: /access logged/i }))

    const rows = within(screen.getByRole('list', { name: /session events/i })).getAllByRole('listitem')
    const inspected = rows.filter(r => r.textContent.includes('graph.inspected'))
    expect(inspected).toHaveLength(1)
    expect(inspected[0]).toHaveTextContent(fabricNodes[1].id)
  })
})

describe('mobile dock', () => {
  let observers
  let RealIO

  beforeEach(() => {
    localStorage.clear()
    resetAudit()
    observers = []
    RealIO = window.IntersectionObserver
    window.IntersectionObserver = class {
      constructor(cb) { this.cb = cb; this.targets = []; observers.push(this) }
      observe(el) { this.targets.push(el) }
      unobserve() {}
      disconnect() {}
      takeRecords() { return [] }
    }
  })

  const observerFor = (className) =>
    observers.find(o => o.targets.some(t => t.classList?.contains(className)))

  it('stays hidden while the hero actions are on screen, then docks when they leave', async () => {
    render(<App />)
    const dock = screen.getByTestId('mobile-dock')
    expect(dock).toHaveAttribute('aria-hidden', 'true')

    const io = observerFor('hero-cta-row')
    expect(io).toBeTruthy()
    const { act } = await import('@testing-library/react')
    act(() => io.cb([{ isIntersecting: false, intersectionRatio: 0 }]))
    expect(dock).toHaveAttribute('aria-hidden', 'false')
    expect(within(dock).getByRole('link', { name: /email/i })).toHaveAttribute('href', contactMailto)
    expect(within(dock).getByRole('link', { name: /^x$/i })).toHaveAttribute('href', 'https://x.com/Mannyflo')
    const resume = within(dock).getByRole('button', { name: /resume/i })
    expect(resume).toHaveClass('dock-primary')

    act(() => io.cb([{ isIntersecting: true, intersectionRatio: 1 }]))
    expect(dock).toHaveAttribute('aria-hidden', 'true')
  })

  it('hides while the resume dialog is open', async () => {
    const user = userEvent.setup()
    render(<App />)
    const io = observerFor('hero-cta-row')
    const { act } = await import('@testing-library/react')
    act(() => io.cb([{ isIntersecting: false, intersectionRatio: 0 }]))
    const dock = screen.getByTestId('mobile-dock')
    await user.click(within(dock).getByRole('button', { name: /resume/i }))
    expect(dock).toHaveAttribute('aria-hidden', 'true')
    window.IntersectionObserver = RealIO
  })
})

// WCAG 2.4.3: closing the dialog puts focus back where the visitor was,
// not on <body>. Radix has no Trigger to return to here.
describe('resume dialog focus return', () => {
  let observers
  let RealIO

  beforeEach(() => {
    localStorage.clear()
    resetAudit()
    observers = []
    RealIO = window.IntersectionObserver
    window.IntersectionObserver = class {
      constructor(cb) { this.cb = cb; this.targets = []; observers.push(this) }
      observe(el) { this.targets.push(el) }
      unobserve() {}
      disconnect() {}
      takeRecords() { return [] }
    }
  })

  afterEach(() => {
    window.IntersectionObserver = RealIO
  })

  const ctaObserver = () =>
    observers.find(o => o.targets.some(t => t.classList?.contains('hero-cta-row')))
  const heroResume = () =>
    within(document.querySelector('.hero-cta-row')).getByRole('link', { name: /^resume$/i })

  it('returns focus to the lede resume button after Escape', async () => {
    const user = userEvent.setup()
    render(<App />)
    const opener = within(document.getElementById('plan')).getByRole('button', { name: /^resume$/i })
    opener.focus()
    await user.keyboard('{Enter}')
    const dialog = await screen.findByRole('dialog')
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true))

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await waitFor(() => expect(opener).toHaveFocus())
  })

  it('returns focus to the mobile dock resume button after Escape', async () => {
    const user = userEvent.setup()
    render(<App />)
    act(() => ctaObserver().cb([{ isIntersecting: false, intersectionRatio: 0 }]))
    const dock = screen.getByTestId('mobile-dock')
    const opener = within(dock).getByRole('button', { name: /resume/i })
    opener.focus()
    await user.keyboard('{Enter}')
    await screen.findByRole('dialog')
    expect(dock).toHaveAttribute('aria-hidden', 'true')

    await user.keyboard('{Escape}')
    expect(dock).toHaveAttribute('aria-hidden', 'false')
    await waitFor(() => expect(opener).toHaveFocus())
  })

  it('returns focus to the hero resume link after the close button', async () => {
    const user = userEvent.setup()
    render(<App />)
    const opener = heroResume()
    opener.focus()
    await user.keyboard('{Enter}')
    const dialog = await screen.findByRole('dialog')

    await user.click(within(dialog).getByRole('button', { name: /close resume/i }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await waitFor(() => expect(opener).toHaveFocus())
  })

  it('falls back to the hero resume link when the dock stays hidden', async () => {
    const user = userEvent.setup()
    render(<App />)
    const io = ctaObserver()
    act(() => io.cb([{ isIntersecting: false, intersectionRatio: 0 }]))
    const dock = screen.getByTestId('mobile-dock')
    within(dock).getByRole('button', { name: /resume/i }).focus()
    await user.keyboard('{Enter}')
    await screen.findByRole('dialog')
    // The hero actions come back on screen while the dialog is up, so the
    // dock is still hidden once it closes and cannot take focus.
    act(() => io.cb([{ isIntersecting: true, intersectionRatio: 1 }]))

    await user.keyboard('{Escape}')
    expect(dock).toHaveAttribute('aria-hidden', 'true')
    await waitFor(() => expect(heroResume()).toHaveFocus())
  })
})
