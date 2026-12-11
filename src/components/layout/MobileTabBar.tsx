'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { clearExploreRestoreFlag, clearScheduleRestoreFlag } from '@/lib/domain/navigationContext';
import { Calendar, Compass, Bookmark, Settings, Search } from 'lucide-react';
import clsx from 'clsx';

interface MobileTabBarProps {
  onSearchOpen: () => void;
}

export function MobileTabBar({ onSearchOpen }: MobileTabBarProps) {
  const pathname = usePathname();

  const tabs = [
    {
      label: 'Schedule',
      href: '/schedule',
      icon: Calendar
    },
    {
      label: 'Explore',
      href: '/explore',
      icon: Compass
    },
    {
      label: 'Search',
      href: '#search',
      isAction: true,
      onClick: onSearchOpen,
      icon: Search
    },
    {
      label: 'Library',
      href: '/library',
      icon: Bookmark
    },
    {
      label: 'Settings',
      href: '/settings',
      icon: Settings
    }
  ];

  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#080A12]/95 border-t border-white/[0.08] backdrop-blur-2xl px-2 py-1.5 safe-area-pb">
      <div className="flex items-center justify-around max-w-md mx-auto">
        {tabs.map((tab) => {
          const isActive = pathname === tab.href;
          const Icon = tab.icon;

          if (tab.isAction) {
            return (
              <button
                key={tab.label}
                onClick={tab.onClick}
                className="flex flex-col items-center justify-center p-2 rounded-xl text-slate-400 hover:text-cyan-300 transition-colors cursor-pointer group"
              >
                <div className="w-8 h-8 rounded-full bg-gradient-to-r from-indigo-600/30 to-cyan-500/20 border border-cyan-500/40 flex items-center justify-center group-hover:scale-110 transition-transform">
                  <Icon className="w-4 h-4 text-cyan-400" />
                </div>
                <span className="text-[10px] font-space font-medium mt-0.5 text-slate-300">
                  {tab.label}
                </span>
              </button>
            );
          }

          return (
            <Link
              key={tab.href}
              href={tab.href}
              prefetch={true}
              onClick={() => {
                if (tab.href === '/explore') clearExploreRestoreFlag();
                if (tab.href === '/schedule') clearScheduleRestoreFlag();
              }}
              className={clsx(
                'flex flex-col items-center justify-center py-1.5 px-3 rounded-xl transition-all relative',
                isActive ? 'text-white' : 'text-slate-400 hover:text-slate-200'
              )}
            >
              <div className="relative">
                <Icon
                  className={clsx(
                    'w-5 h-5 transition-transform duration-200',
                    isActive ? 'text-cyan-400 scale-110' : 'text-slate-400'
                  )}
                />
                {isActive && (
                  <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-cyan-400 shadow-sm shadow-cyan-400 animate-pulse" />
                )}
              </div>
              <span
                className={clsx(
                  'text-[10px] font-space font-medium mt-1 tracking-tight',
                  isActive ? 'text-cyan-300 font-semibold' : 'text-slate-400'
                )}
              >
                {tab.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
