'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { MoreHorizontal } from 'lucide-react'
import { NAV_LINKS, OPEN_NAV_EVENT, isNavActive } from './navLinks'

const primaryTabs = NAV_LINKS.filter(l => l.primary)
const moreTabs = NAV_LINKS.filter(l => !l.primary)
const MORE_PATHS = [...moreTabs.map(l => l.href), '/settings', '/review']

export default function BottomTabBar() {
  const pathname = usePathname()
  const moreActive = MORE_PATHS.some(href => isNavActive(pathname, href))
  const itemClass = (active: boolean) =>
    `flex-1 flex flex-col items-center justify-center py-2 gap-0.5 transition-colors ${
      active ? 'text-blue-600' : 'text-gray-400 hover:text-gray-600'
    }`

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 bg-white border-t border-gray-200 flex md:hidden safe-area-inset-bottom no-print">
      {primaryTabs.map(({ href, Icon, label }) => {
        const isActive = isNavActive(pathname, href)
        return (
          <Link key={href} href={href} className={itemClass(isActive)} aria-current={isActive ? 'page' : undefined}>
            <Icon className="w-5 h-5" strokeWidth={isActive ? 2.5 : 2} />
            <span className="text-xs">{label}</span>
          </Link>
        )
      })}
      <button
        type="button"
        onClick={() => window.dispatchEvent(new Event(OPEN_NAV_EVENT))}
        className={itemClass(moreActive)}
        aria-label="更多功能"
      >
        <MoreHorizontal className="w-5 h-5" strokeWidth={moreActive ? 2.5 : 2} />
        <span className="text-xs">更多</span>
      </button>
    </nav>
  )
}
