'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  BarChart3,
  Building2,
  ChevronDown,
  Code2,
  KeyRound,
  Loader2,
  LogOut,
  MailPlus,
  Menu,
  RefreshCw,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { RouteWatchLogo } from '@/components/brand/logo';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Separator } from '@/components/ui/separator';
import { formatApiErrorMessage } from '@/lib/api-client';
import { ROLE_LABELS, canManageTenant, useCurrentUser, useLogout } from '@/lib/auth';
import { cn } from '@/lib/utils';

interface NavItem {
  href: string;
  label: string;
  icon: typeof BarChart3;
  requiresManager?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { href: '/dashboard', label: 'Analytics', icon: BarChart3 },
  { href: '/clients', label: 'Clients & Keys', icon: Building2 },
  { href: '/invites', label: 'Invites', icon: MailPlus, requiresManager: true },
  { href: '/integrate', label: 'Integrate', icon: Code2 },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const { data: user, isLoading, isError, error, refetch } = useCurrentUser();
  const logout = useLogout();

  useEffect(() => {
    if (!isLoading && !isError && !user) {
      router.replace('/login');
    }
  }, [isLoading, isError, user, router]);

  async function handleLogout() {
    try {
      await logout.mutateAsync();
      toast.success('Signed out');
      router.replace('/login');
    } catch (err) {
      toast.error(formatApiErrorMessage(err, 'Failed to sign out.'));
    }
  }

  if (isLoading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background text-muted-foreground">
        <Loader2 className="size-5 animate-spin text-primary" />
        <p className="text-sm">Loading RouteWatch workspace...</p>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-4 text-center">
        <div className="space-y-1">
          <h1 className="text-lg font-semibold">Unable to reach RouteWatch API</h1>
          <p className="max-w-md text-sm text-muted-foreground">
            {formatApiErrorMessage(
              error,
              'If the backend is on a free Render instance, it may still be waking up.'
            )}
          </p>
        </div>
        <Button onClick={() => refetch()}>
          <RefreshCw className="mr-2 size-4" />
          Retry connection
        </Button>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  const visibleNav = NAV_ITEMS.filter(item => !item.requiresManager || canManageTenant(user.role));

  const sidebarContent = (
    <div className="flex h-full flex-col bg-card">
      <div className="flex h-14 items-center justify-between px-4">
        <Link href="/dashboard" onClick={() => setMobileNavOpen(false)}>
          <RouteWatchLogo size={30} />
        </Link>
        <Button
          variant="ghost"
          size="icon"
          className="lg:hidden"
          onClick={() => setMobileNavOpen(false)}
          aria-label="Close navigation"
        >
          <X className="size-4" />
        </Button>
      </div>

      <Separator />

      <nav className="flex-1 space-y-1 p-3">
        {visibleNav.map(item => {
          const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileNavOpen(false)}
              className={cn(
                'flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-primary/15 text-primary'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              )}
            >
              <Icon className="size-4 shrink-0" />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <Separator />

      <div className="p-3 text-xs text-muted-foreground">
        <div className="flex items-center justify-between rounded-md border border-border/60 bg-background/60 px-3 py-2">
          <span>Role</span>
          <Badge variant="secondary" className="text-[11px]">
            {ROLE_LABELS[user.role]}
          </Badge>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Desktop sidebar */}
      <aside className="hidden w-60 shrink-0 border-r border-border lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <button
            type="button"
            aria-label="Close navigation backdrop"
            className="fixed inset-0 bg-black/60"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 w-64 border-r border-border">{sidebarContent}</aside>
        </div>
      )}

      {/* Main content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-background/85 px-4 backdrop-blur lg:px-6">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation"
            >
              <Menu className="size-5" />
            </Button>
            <div className="hidden items-center gap-2 text-sm text-muted-foreground sm:flex">
              <span className="size-2 rounded-full bg-emerald-500" />
              <span>API Connected</span>
            </div>
          </div>

          <DropdownMenu>
            <DropdownMenuTrigger className="flex items-center gap-2 rounded-md border border-border bg-card px-3 py-1.5 text-sm outline-none transition-colors hover:bg-muted">
              <span className="max-w-[140px] truncate font-medium">{user.username}</span>
              <ChevronDown className="size-3.5 text-muted-foreground" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <div className="px-2 py-1.5">
                <p className="text-sm font-medium">{user.username}</p>
                <p className="truncate text-xs text-muted-foreground">{user.email}</p>
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => router.push('/settings/security')}
                className="cursor-pointer"
              >
                <KeyRound className="mr-2 size-4" />
                Security &amp; Password
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                disabled={logout.isPending}
                onClick={handleLogout}
                className="cursor-pointer text-destructive focus:text-destructive"
              >
                <LogOut className="mr-2 size-4" />
                {logout.isPending ? 'Signing out...' : 'Sign out'}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 lg:p-6">{children}</main>
      </div>
    </div>
  );
}
