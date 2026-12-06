import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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

  it('defines typography, container spacing, grid width, and border-radius tokens', () => {
    expect(cssContent).toContain("'Plus Jakarta Sans'");
    expect(cssContent).toContain("'Google Sans Code'");
    expect(cssContent).toContain('1016px');
    expect(cssContent).toContain('242px');
    expect(cssContent).toContain('--radius-sm: 4px');
    expect(cssContent).toContain('--radius-md: 8px');
    expect(cssContent).toContain('--radius-lg: 12px');
    expect(cssContent).toContain('--radius-full: 9999px');
  });

  it('renders shadcn/ui Button, Badge, and Card mapped to SanVe tokens', () => {
    render(
      <Card>
        <CardHeader>
          <CardTitle>SanVé Flight</CardTitle>
        </CardHeader>
        <CardContent>
          <Badge variant="success">Confirmed</Badge>
          <Button variant="accent">Đặt vé ngay</Button>
        </CardContent>
      </Card>,
    );

    expect(screen.getByRole('heading', { name: 'SanVé Flight' })).toBeInTheDocument();
    expect(screen.getByText('Confirmed')).toHaveClass('text-semantic-success');
    expect(screen.getByRole('button', { name: 'Đặt vé ngay' })).toHaveClass(
      'bg-brand-accent',
      'text-brand-navy',
    );
  });
});
