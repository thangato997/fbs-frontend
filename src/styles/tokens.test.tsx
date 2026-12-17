import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import cssContent from './index.css?raw';

describe('SanVe Design Tokens & shadcn/ui', () => {
  it('defines all SanVe brand, semantic, and neutral hex colors in index.css', () => {
    const requiredHexes = [
      '#2474e5',
      '#1b5ec2',
      '#ebf3fe',
      '#0f274a',
      '#ffd333',
      '#f5c400',
      '#eb5757',
      '#27ae60',
      '#f2994a',
      '#141414',
      '#474747',
      '#858585',
      '#e0e0e0',
    ];

    for (const hex of requiredHexes) {
      expect(cssContent.toLowerCase()).toContain(hex);
    }
  });

  it('sets cursor:pointer in the base layer for enabled interactive controls', () => {
    const baseLayer = cssContent.slice(cssContent.indexOf('@layer base'));

    expect(baseLayer.length).toBeGreaterThan(0);
    expect(baseLayer).toContain("input[type='checkbox']");
    expect(baseLayer).toContain("input[type='radio']");
    expect(baseLayer).toContain("input[type='range']");
    expect(baseLayer).toContain("input[type='color']");
    expect(baseLayer).toContain("input[type='file']");
    expect(baseLayer).toContain('select,');
    expect(baseLayer).toContain('summary,');
    expect(baseLayer).toContain("[role='button']");
    expect(baseLayer).toContain("[role='link']");
    expect(baseLayer).toContain("[role='tab']");
    expect(baseLayer).toContain("[role='menuitem']");
    expect(baseLayer).toContain("[role='menuitemcheckbox']");
    expect(baseLayer).toContain("[role='menuitemradio']");
    expect(baseLayer).toContain("[role='option']");
    expect(baseLayer).toContain("[role='switch']");
    expect(baseLayer).toContain("[role='checkbox']");
    expect(baseLayer).toContain("[role='radio']");
    expect(baseLayer).toContain("[role='combobox']");
    expect(baseLayer).toMatch(
      /:where\([\s\S]*\bbutton\b[\s\S]*\):not\(:disabled\):not\(\[aria-disabled='true'\]\)\s*\{\s*cursor:\s*pointer;/,
    );
  });

  it('defines Figma typography scale, spacing, grid, shadows, and border-radius tokens', () => {
    expect(cssContent).toContain("'Plus Jakarta Sans'");
    expect(cssContent).toContain("'Google Sans Code'");
    expect(cssContent).toContain('--text-h2: 1.5rem');
    expect(cssContent).toContain('--text-h3--line-height: 1.5rem');
    expect(cssContent).toContain('--text-headline: 1rem');
    expect(cssContent).toContain('--text-button: 0.9375rem');
    expect(cssContent).toContain('--text-body--line-height: 1.25rem');
    expect(cssContent).toContain('--text-small: 0.75rem');
    expect(cssContent).toContain('1016px');
    expect(cssContent).toContain('242px');
    expect(cssContent).toContain('--spacing-header: 72px');
    expect(cssContent).toContain('--spacing-section: 48px');
    expect(cssContent).toContain('--shadow-card:');
    expect(cssContent).toContain('--shadow-floating:');
    expect(cssContent).toContain('--radius-sm: 4px');
    expect(cssContent).toContain('--radius-md: 8px');
    expect(cssContent).toContain('--radius-lg: 12px');
    expect(cssContent).toContain('--radius-full: 9999px');
  });

  it('preserves custom typography scale classes alongside text color classes in cn()', () => {
    expect(cn('text-h3 font-bold text-brand-navy')).toBe('text-h3 font-bold text-brand-navy');
    expect(cn('text-headline text-text-primary')).toBe('text-headline text-text-primary');
    expect(cn('text-button text-brand-navy')).toBe('text-button text-brand-navy');
    expect(cn('text-small text-text-muted')).toBe('text-small text-text-muted');
    expect(cn('text-caption text-semantic-success-foreground')).toBe(
      'text-caption text-semantic-success-foreground',
    );
    expect(cn('text-h3 text-h1')).toBe('text-h1');
    expect(cn('text-text-primary text-brand-navy')).toBe('text-brand-navy');
  });

  it('renders shadcn/ui Button, Badge, and Card mapped to SanVe tokens and WCAG foregrounds', () => {
    render(
      <Card>
        <CardHeader>
          <CardTitle>SanVé Flight</CardTitle>
          <CardDescription>All-in pricing upfront</CardDescription>
        </CardHeader>
        <CardContent>
          <Badge variant="success">Confirmed</Badge>
          <Button variant="accent">Đặt vé ngay</Button>
        </CardContent>
      </Card>,
    );

    expect(screen.getByRole('heading', { name: 'SanVé Flight' })).toHaveClass(
      'text-h3',
      'text-text-primary',
    );
    expect(screen.getByText('All-in pricing upfront')).toHaveClass(
      'text-body',
      'text-text-secondary',
    );
    expect(screen.getByText('Confirmed')).toHaveClass(
      'text-caption',
      'text-semantic-success-foreground',
    );
    expect(screen.getByRole('button', { name: 'Đặt vé ngay' })).toHaveClass(
      'bg-brand-accent',
      'text-brand-navy',
      'text-button',
    );
  });
});
