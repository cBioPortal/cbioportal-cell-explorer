import { useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Button, Drawer, Layout, Menu, Typography, type MenuProps } from 'antd'
import { ArrowLeftOutlined, MenuFoldOutlined, MenuOutlined, MenuUnfoldOutlined } from '@ant-design/icons'
import BrandingHeader from './BrandingHeader'
import UserAvatar from './UserAvatar'
import { usePhoneLayout } from '../hooks/useNarrowLayout'

const { Sider, Content } = Layout

/**
 * Shell for work pages (admin now; harmonization and schema later). Its frame
 * copies the viewer's left sidebar — branding on top, account at the bottom,
 * folds to an icon rail — but holds navigation, not controls. The landing and
 * collection pages keep their branded header; the viewer keeps its own layout.
 */

export interface AppShellItem {
  key: string
  label: string
  icon?: ReactNode
  /** Route this item links to; it stays selected on deeper routes under it. */
  to: string
  /** Items sharing a group sit under one heading, in first-appearance order. */
  group?: string
}

const SIDER_WIDTH = 280
// Matches the viewer's collapsed rail.
const COLLAPSED_WIDTH = 60
const COLLAPSED_KEY = 'cce.appShell.collapsed'
const BORDER = '1px solid #f0f0f0'

/** Key of the item whose route is the longest match for `pathname`. */
export function selectedKey(pathname: string, items: AppShellItem[]): string | undefined {
  let best: AppShellItem | undefined
  for (const item of items) {
    const matches = pathname === item.to || pathname.startsWith(`${item.to}/`)
    if (matches && (!best || item.to.length > best.to.length)) best = item
  }
  return best?.key
}

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === '1'
  } catch {
    return false
  }
}

function writeCollapsed(collapsed: boolean) {
  try {
    localStorage.setItem(COLLAPSED_KEY, collapsed ? '1' : '0')
  } catch {
    // Storage blocked (private mode etc.): the choice lasts for this visit only.
  }
}

type MenuItems = NonNullable<MenuProps['items']>

/**
 * Menu entries with group headings. The collapsed rail has no room for
 * headings, so groups are split by dividers there instead.
 */
function groupedMenuItems(items: AppShellItem[], collapsed: boolean, onNavigate?: () => void): MenuItems {
  const entry = (item: AppShellItem) => ({
    key: item.key,
    icon: item.icon,
    label: <Link to={item.to} onClick={onNavigate}>{item.label}</Link>,
  })
  const out: MenuItems = []
  const groups = new Map<string, ReturnType<typeof entry>[]>()
  for (const item of items) {
    if (!item.group) {
      out.push(entry(item))
      continue
    }
    let children = groups.get(item.group)
    if (!children) {
      children = []
      groups.set(item.group, children)
      if (collapsed) {
        if (out.length) out.push({ type: 'divider', key: `divider-${item.group}` })
      } else {
        out.push({ type: 'group', key: `group-${item.group}`, label: item.group, children })
      }
    }
    if (collapsed) out.push(entry(item))
    else children.push(entry(item))
  }
  return out
}

interface ContentsProps {
  label?: string
  items: AppShellItem[]
  collapsed: boolean
  onNavigate?: () => void
  toggle?: ReactNode
}

function SidebarContents({ label, items, collapsed, onNavigate, toggle }: ContentsProps) {
  const { pathname } = useLocation()
  const selected = selectedKey(pathname, items)
  const menuItems = groupedMenuItems(items, collapsed, onNavigate)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {collapsed ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '12px 0', borderBottom: BORDER }}>
          <Link to="/" style={{ textDecoration: 'none' }}>
            <Typography.Text strong style={{ fontSize: 11 }}>CCE</Typography.Text>
          </Link>
        </div>
      ) : (
        <BrandingHeader />
      )}
      <div style={{ flex: 1, overflow: 'auto', paddingTop: 8 }}>
        {label && !collapsed && (
          <div style={{ padding: '4px 24px 4px', fontSize: 12, fontWeight: 600, color: '#666', textTransform: 'uppercase' }}>
            {label}
          </div>
        )}
        <Menu
          mode="inline"
          inlineCollapsed={collapsed}
          selectedKeys={selected ? [selected] : []}
          items={menuItems}
          style={{ borderInlineEnd: 'none' }}
        />
      </div>
      <div style={{ borderTop: BORDER }}>
        {toggle}
        <Link
          to="/"
          onClick={onNavigate}
          aria-label="Back to Cell Explorer"
          style={{ display: 'flex', alignItems: 'center', gap: 8, padding: collapsed ? '10px 0' : '10px 16px', justifyContent: collapsed ? 'center' : 'flex-start', fontSize: 13 }}
        >
          <ArrowLeftOutlined />
          {!collapsed && <span>Back to Cell Explorer</span>}
        </Link>
        <div style={{ padding: collapsed ? '8px 0 12px' : '8px 16px 12px', display: 'flex', justifyContent: collapsed ? 'center' : 'flex-start' }}>
          <UserAvatar showName={!collapsed} />
        </div>
      </div>
    </div>
  )
}

interface AppShellProps {
  /** Section heading above the nav items, e.g. "Admin". */
  label?: string
  items: AppShellItem[]
  children: ReactNode
}

export default function AppShell({ label, items, children }: AppShellProps) {
  const phone = usePhoneLayout()
  const [collapsed, setCollapsed] = useState(readCollapsed)
  const [drawerOpen, setDrawerOpen] = useState(false)

  const setAndSave = (next: boolean) => {
    setCollapsed(next)
    writeCollapsed(next)
  }

  if (phone) {
    return (
      <Layout style={{ minHeight: '100vh', background: '#fff' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', borderBottom: BORDER, position: 'sticky', top: 0, background: '#fff', zIndex: 10 }}>
          <Button type="text" icon={<MenuOutlined />} aria-label="Open menu" onClick={() => setDrawerOpen(true)} />
          <Link to="/" style={{ textDecoration: 'none' }}>
            <Typography.Text strong>Cell Explorer</Typography.Text>
          </Link>
          {label && <Typography.Text type="secondary">· {label}</Typography.Text>}
        </div>
        <Drawer
          placement="left"
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          closable={false}
          size={SIDER_WIDTH}
          styles={{ body: { padding: 0 } }}
        >
          <SidebarContents label={label} items={items} collapsed={false} onNavigate={() => setDrawerOpen(false)} />
        </Drawer>
        <Content style={{ padding: 16 }}>{children}</Content>
      </Layout>
    )
  }

  const toggle = (
    <Button
      type="text"
      block
      icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
      aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
      onClick={() => setAndSave(!collapsed)}
      style={{ color: '#999', borderRadius: 0 }}
    />
  )

  return (
    <Layout style={{ height: '100vh', background: '#fff' }}>
      <Sider
        width={SIDER_WIDTH}
        collapsible
        collapsed={collapsed}
        collapsedWidth={COLLAPSED_WIDTH}
        trigger={null}
        theme="light"
        style={{ borderRight: BORDER, background: '#fff', transition: 'width 200ms ease' }}
      >
        <SidebarContents label={label} items={items} collapsed={collapsed} toggle={toggle} />
      </Sider>
      <Content style={{ padding: 24, overflow: 'auto', background: '#fff' }}>{children}</Content>
    </Layout>
  )
}
