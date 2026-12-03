import { useRef } from 'react'
import { Link } from '@tanstack/react-router'
import { Menu, X } from 'lucide-react'
import { BrandMark } from '#/components/brand-mark'
import { useSession } from '#/lib/auth-client'

const SECTIONS = [
  { href: '#in-short', number: '01', label: 'In short' },
  { href: '#scenarios', number: '02', label: 'Relatable' },
  { href: '#science', number: '03', label: 'Science' },
  { href: '#how-it-works', number: '04', label: 'Method' },
  { href: '#compare', number: '05', label: 'Compare' },
  { href: '#faq', number: '06', label: 'FAQ' },
]

export function NavHeader() {
  const { data: session } = useSession()
  const menuRef = useRef<HTMLDetailsElement>(null)
  const closeMenu = () => menuRef.current?.removeAttribute('open')

  return (
    <header className="sticky top-0 z-50 border-b border-[#0d1b2a14] bg-[#faf8f5]/85 pt-[env(safe-area-inset-top)] backdrop-blur-md">
      <div className="relative mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-5 sm:py-4">
        <Link
          to="/"
          className="group flex shrink-0 items-center gap-2.5 transition-transform duration-200 hover:scale-[1.02]"
        >
          <BrandMark className="size-6 text-[#2b66f2] transition-transform duration-300 group-hover:rotate-[-6deg]" />
          <span className="font-sans text-xl font-bold tracking-tight text-[#0d1b2a]">
            StakeFit
          </span>
        </Link>

        <nav className="hidden items-center gap-7 text-xs font-semibold tracking-wide text-[#5a6678] lg:flex">
          {SECTIONS.map((section) => (
            <a key={section.href} href={section.href} className="transition-colors hover:text-[#0d1b2a]">
              <span className="text-[#2b66f2] font-mono mr-1">{section.number}</span> {section.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          {session ? (
            <Link to="/dashboard" className="btn-quippy px-4 py-2.5 text-xs sm:px-5">
              Go to Dashboard
            </Link>
          ) : (
            <>
              <Link
                to="/login"
                className="hidden px-2 py-2.5 text-xs font-bold text-[#5a6678] hover:text-[#0d1b2a] sm:inline-block"
              >
                Sign in
              </Link>
              <Link to="/login" className="btn-quippy px-4 py-2.5 text-xs sm:px-5">
                Get Started
              </Link>
            </>
          )}

          {/* Section links for phones and tablets, where the inline nav is hidden. */}
          <details ref={menuRef} className="group lg:hidden">
            <summary
              aria-label="Open section menu"
              className="grid size-10 place-items-center rounded-full border border-[#0d1b2a14] bg-white text-[#0d1b2a]"
            >
              <Menu className="size-5 group-open:hidden" aria-hidden="true" />
              <X className="hidden size-5 group-open:block" aria-hidden="true" />
            </summary>
            <nav
              aria-label="Page sections"
              className="absolute inset-x-4 top-full mt-2 rounded-2xl border border-[#0d1b2a14] bg-white p-2 shadow-xl sm:inset-x-auto sm:right-5 sm:w-64"
            >
              {SECTIONS.map((section) => (
                <a
                  key={section.href}
                  href={section.href}
                  onClick={closeMenu}
                  className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-[#0d1b2a] hover:bg-[#faf8f5]"
                >
                  <span className="font-mono text-xs text-[#2b66f2]">{section.number}</span>
                  {section.label}
                </a>
              ))}
              {session ? null : (
                <Link
                  to="/login"
                  onClick={closeMenu}
                  className="mt-1 flex min-h-11 items-center rounded-xl border-t border-[#0d1b2a0d] px-3 text-sm font-bold text-[#2b66f2] sm:hidden"
                >
                  Sign in
                </Link>
              )}
            </nav>
          </details>
        </div>
      </div>
    </header>
  )
}
