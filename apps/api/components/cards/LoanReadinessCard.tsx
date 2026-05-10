'use client';

import { Download } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';

type LoanScore = {
  score: number;
  breakdown: {
    revenueStability: number;
    profitability: number;
    dataHistory: number;
    formalRegistration: number;
    taxCompliance: number;
  };
  gaps: Array<{ key: string; label: string; pointsAvailable: number }>;
  recommendedLenders: string[];
};

const DIMENSION_LABELS: Record<keyof LoanScore['breakdown'], string> = {
  revenueStability: 'Revenue stability',
  profitability: 'Profitability',
  dataHistory: 'Data history',
  formalRegistration: 'Formal registration',
  taxCompliance: 'Tax compliance',
};

export function LoanReadinessCard({ score }: { score: LoanScore }) {
  const tone = score.score >= 70 ? 'success' : score.score >= 40 ? 'warning' : 'destructive';

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle className="flex items-center justify-between gap-2">
          <span>Loan readiness</span>
          <Badge variant={tone}>{score.score}/100</Badge>
        </CardTitle>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="space-y-2">
          {(Object.keys(DIMENSION_LABELS) as Array<keyof LoanScore['breakdown']>).map((k) => (
            <Bar key={k} label={DIMENSION_LABELS[k]} value={score.breakdown[k]} />
          ))}
        </div>

        {score.gaps.length > 0 && (
          <div>
            <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Top actions to improve
            </h4>
            <ul className="space-y-1 text-sm">
              {score.gaps.slice(0, 4).map((g) => (
                <li key={g.key} className="flex items-baseline justify-between gap-2">
                  <span>{g.label}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    +{g.pointsAvailable}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div>
          <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Recommended lenders
          </h4>
          <div className="flex flex-wrap gap-1">
            {score.recommendedLenders.map((l) => (
              <Badge key={l} variant="outline">
                {l}
              </Badge>
            ))}
          </div>
        </div>
      </CardContent>

      <CardFooter className="justify-end">
        <a
          className={buttonVariants({ variant: 'outline', size: 'sm' })}
          href="/api/sme/report/loan"
          target="_blank"
          rel="noreferrer"
        >
          <Download className="mr-2 h-4 w-4" /> Download package
        </a>
      </CardFooter>
    </Card>
  );
}

function Bar({ label, value }: { label: string; value: number }) {
  const tint = value >= 70 ? 'bg-emerald-500' : value >= 40 ? 'bg-amber-500' : 'bg-red-500';
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between text-xs">
        <span>{label}</span>
        <span className="text-muted-foreground tabular-nums">{value}</span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
        <div className={`h-full ${tint}`} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
      </div>
    </div>
  );
}
