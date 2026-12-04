'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { themeForPath } from '@/lib/sectionTheme';

/**
 * Brand page header. The banner is tinted with the colour of whichever
 * section the current page belongs to (People, Gatherings, Discipleship,
 * Reports, Settings), under a constant gold rule. Dashboard has no section
 * and stays navy. Colours: src/lib/sectionTheme.ts — styles: .ph-* in
 * globals.css.
 */
export default function PageHeader({
  title,
  subtitle,
  icon,
  actions,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  const pathname = usePathname();
  const theme = themeForPath(pathname || '');

  return (
    <div
      className="ph-banner rounded-xl overflow-hidden shadow-sm"
      data-section={theme.id}
      style={{
        '--sec': theme.color,
        '--sec-light': theme.light,
        '--sec-tint': theme.tint,
      } as React.CSSProperties}
    >
      <div className="px-5 py-5 md:px-6 flex items-center gap-4 flex-wrap">
        <div className="flex-1 min-w-0">
          {theme.label && (
            <div className="ph-section text-[11px] font-semibold uppercase tracking-wider mb-1">
              {theme.label}
            </div>
          )}
          <h1 className="text-2xl font-bold font-display italic text-white flex items-center gap-2">
            {icon && <span className="ph-icon [&_svg]:text-current">{icon}</span>}
            {title}
          </h1>
          {subtitle && <div className="text-sm text-primary-200 mt-0.5">{subtitle}</div>}
        </div>
        {actions && <div className="flex items-center gap-2 flex-wrap">{actions}</div>}
      </div>
    </div>
  );
}
