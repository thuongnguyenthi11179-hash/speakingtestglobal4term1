import React, { useEffect, useRef, useState } from 'react';
import * as d3 from 'd3';
import { UNITS } from '../data/questions';
import type { SavedSessionRecord } from '../types';

export interface UnitPerformanceDatum {
  unitNumber: number;
  unitLabel: string;
  unitTitle: string;
  correct: number;
  total: number;
  percent: number;
}

interface UnitAnalyticsChartProps {
  data: UnitPerformanceDatum[];
}

export const UnitAnalyticsChart: React.FC<UnitAnalyticsChartProps> = ({ data }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [tooltip, setTooltip] = useState<{
    x: number;
    y: number;
    datum: UnitPerformanceDatum;
  } | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(640);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width ?? 640;
      if (width > 120) setContainerWidth(Math.floor(width));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl || data.length === 0) return;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    const width = containerWidth;
    const rowHeight = 30;
    const margin = { top: 10, right: 56, bottom: 26, left: 74 };
    const innerWidth = Math.max(120, width - margin.left - margin.right);
    const innerHeight = data.length * rowHeight;
    const height = innerHeight + margin.top + margin.bottom;

    svg
      .attr('width', width)
      .attr('height', height)
      .attr('role', 'img')
      .attr('aria-label', 'Biểu đồ tỉ lệ đạt theo từng Unit');

    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

    const xScale = d3.scaleLinear().domain([0, 100]).range([0, innerWidth]);
    const yScale = d3
      .scaleBand()
      .domain(data.map((d) => d.unitLabel))
      .range([0, innerHeight])
      .padding(0.28);

    // Subtle vertical grid lines
    g.append('g')
      .attr('class', 'grid')
      .selectAll('line')
      .data([0, 25, 50, 75, 100])
      .join('line')
      .attr('x1', (d) => xScale(d))
      .attr('x2', (d) => xScale(d))
      .attr('y1', 0)
      .attr('y2', innerHeight)
      .attr('stroke', '#e2e8f0')
      .attr('stroke-dasharray', '3,3');

    // Bottom % axis
    const xAxis = d3
      .axisBottom(xScale)
      .tickValues([0, 25, 50, 75, 100])
      .tickFormat((d) => `${d}%`)
      .tickSize(0);

    g.append('g')
      .attr('transform', `translate(0,${innerHeight + 6})`)
      .call(xAxis)
      .call((sel) => sel.select('.domain').remove())
      .selectAll('text')
      .attr('fill', '#64748b')
      .style('font-size', '11px')
      .style('font-weight', '600');

    // Left Unit labels
    g.append('g')
      .selectAll('text')
      .data(data)
      .join('text')
      .attr('x', -10)
      .attr('y', (d) => (yScale(d.unitLabel) ?? 0) + yScale.bandwidth() / 2)
      .attr('dy', '0.35em')
      .attr('text-anchor', 'end')
      .attr('fill', '#1e293b')
      .style('font-size', '12px')
      .style('font-weight', '700')
      .text((d) => d.unitLabel);

    // Track background bars
    g.selectAll('.bar-bg')
      .data(data)
      .join('rect')
      .attr('class', 'bar-bg')
      .attr('x', 0)
      .attr('y', (d) => yScale(d.unitLabel) ?? 0)
      .attr('width', innerWidth)
      .attr('height', yScale.bandwidth())
      .attr('rx', 6)
      .attr('fill', '#f1f5f9');

    // Color scale based on mastery percentage
    const barColor = (pct: number) =>
      pct >= 80 ? '#10b981' : pct >= 50 ? '#0284c7' : '#f59e0b';

    // Animated data bars
    g.selectAll('.bar-fill')
      .data(data)
      .join('rect')
      .attr('class', 'bar-fill')
      .attr('x', 0)
      .attr('y', (d) => yScale(d.unitLabel) ?? 0)
      .attr('height', yScale.bandwidth())
      .attr('rx', 6)
      .attr('fill', (d) => barColor(d.percent))
      .attr('width', 0)
      .style('cursor', 'pointer')
      .on('mouseenter', function (event, d) {
        d3.select(this).attr('opacity', 0.85);
        const rect = containerRef.current?.getBoundingClientRect();
        if (rect) {
          setTooltip({
            x: event.clientX - rect.left,
            y: event.clientY - rect.top,
            datum: d,
          });
        }
      })
      .on('mousemove', function (event, d) {
        const rect = containerRef.current?.getBoundingClientRect();
        if (rect) {
          setTooltip({
            x: event.clientX - rect.left,
            y: event.clientY - rect.top,
            datum: d,
          });
        }
      })
      .on('mouseleave', function () {
        d3.select(this).attr('opacity', 1);
        setTooltip(null);
      })
      .transition()
      .duration(550)
      .delay((_, i) => i * 40)
      .attr('width', (d) => Math.max(d.percent > 0 ? 6 : 0, xScale(d.percent)));

    // Right value labels
    g.selectAll('.bar-val')
      .data(data)
      .join('text')
      .attr('class', 'bar-val')
      .attr('x', innerWidth + 8)
      .attr('y', (d) => (yScale(d.unitLabel) ?? 0) + yScale.bandwidth() / 2)
      .attr('dy', '0.35em')
      .attr('fill', '#334155')
      .style('font-size', '11px')
      .style('font-weight', '700')
      .text((d) => `${d.correct}/${d.total}`);
  }, [data, containerWidth]);

  if (data.length === 0) return null;

  return (
    <div ref={containerRef} className="relative w-full">
      <svg ref={svgRef} className="w-full block overflow-visible" />
      {tooltip && (
        <div
          className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full bg-slate-900 text-white text-[11px] rounded-xl px-3 py-1.5 shadow-lg whitespace-nowrap"
          style={{
            left: Math.min(Math.max(tooltip.x, 80), containerWidth - 80),
            top: Math.max(tooltip.y - 8, 36),
          }}
        >
          <div className="font-bold">
            {tooltip.datum.unitLabel}: {tooltip.datum.unitTitle}
          </div>
          <div className="text-sky-200">
            Đạt {tooltip.datum.correct}/{tooltip.datum.total} câu ({tooltip.datum.percent}%)
          </div>
        </div>
      )}
    </div>
  );
};

interface HistoryTrendChartProps {
  history: SavedSessionRecord[];
}

export const HistoryTrendChart: React.FC<HistoryTrendChartProps> = ({ history }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [width, setWidth] = useState<number>(600);
  const [hovered, setHovered] = useState<{
    x: number;
    y: number;
    rec: SavedSessionRecord;
    score10: number;
  } | null>(null);

  const items = [...history].slice(0, 12).reverse();

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? 600;
      if (w > 120) setWidth(Math.floor(w));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl || items.length < 2) return;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    const height = 148;
    const margin = { top: 14, right: 18, bottom: 26, left: 36 };
    const innerWidth = Math.max(120, width - margin.left - margin.right);
    const innerHeight = height - margin.top - margin.bottom;

    svg
      .attr('width', width)
      .attr('height', height)
      .attr('role', 'img')
      .attr('aria-label', 'Biểu đồ điểm số các lượt thi gần nhất');

    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

    const points = items.map((rec, idx) => ({
      idx,
      label: `#${idx + 1}`,
      score10:
        rec.totalQuestions > 0
          ? Math.round((rec.score / rec.totalQuestions) * 100) / 10
          : 0,
      rec,
    }));

    const xScale = d3
      .scalePoint()
      .domain(points.map((p) => p.label))
      .range([0, innerWidth])
      .padding(0.2);

    const yScale = d3.scaleLinear().domain([0, 10]).range([innerHeight, 0]);

    // Horizontal guide lines
    g.selectAll('.h-grid')
      .data([0, 5, 8, 10])
      .join('line')
      .attr('x1', 0)
      .attr('x2', innerWidth)
      .attr('y1', (d) => yScale(d))
      .attr('y2', (d) => yScale(d))
      .attr('stroke', '#e2e8f0')
      .attr('stroke-dasharray', '3,3');

    g.append('g')
      .call(d3.axisLeft(yScale).tickValues([0, 5, 10]).tickSize(0))
      .call((s) => s.select('.domain').remove())
      .selectAll('text')
      .attr('fill', '#64748b')
      .style('font-size', '10px')
      .style('font-weight', '600');

    g.append('g')
      .attr('transform', `translate(0,${innerHeight + 4})`)
      .call(d3.axisBottom(xScale).tickSize(0))
      .call((s) => s.select('.domain').remove())
      .selectAll('text')
      .attr('fill', '#64748b')
      .style('font-size', '10px');

    const area = d3
      .area<(typeof points)[number]>()
      .x((d) => xScale(d.label) ?? 0)
      .y0(innerHeight)
      .y1((d) => yScale(d.score10))
      .curve(d3.curveMonotoneX);

    const line = d3
      .line<(typeof points)[number]>()
      .x((d) => xScale(d.label) ?? 0)
      .y((d) => yScale(d.score10))
      .curve(d3.curveMonotoneX);

    g.append('path').datum(points).attr('fill', '#bae6fd').attr('fill-opacity', 0.4).attr('d', area);

    g.append('path')
      .datum(points)
      .attr('fill', 'none')
      .attr('stroke', '#0284c7')
      .attr('stroke-width', 2.5)
      .attr('d', line);

    g.selectAll('circle')
      .data(points)
      .join('circle')
      .attr('cx', (d) => xScale(d.label) ?? 0)
      .attr('cy', (d) => yScale(d.score10))
      .attr('r', 5)
      .attr('fill', '#ffffff')
      .attr('stroke', '#0284c7')
      .attr('stroke-width', 2.5)
      .style('cursor', 'pointer')
      .on('mouseenter', function (event, d) {
        d3.select(this).attr('r', 7).attr('fill', '#0284c7');
        const rect = containerRef.current?.getBoundingClientRect();
        if (rect) {
          setHovered({
            x: event.clientX - rect.left,
            y: event.clientY - rect.top,
            rec: d.rec,
            score10: d.score10,
          });
        }
      })
      .on('mouseleave', function () {
        d3.select(this).attr('r', 5).attr('fill', '#ffffff');
        setHovered(null);
      });
  }, [items, width]);

  if (items.length < 2) return null;

  return (
    <div ref={containerRef} className="relative w-full">
      <svg ref={svgRef} className="w-full block overflow-visible" />
      {hovered && (
        <div
          className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full bg-slate-900 text-white text-[11px] rounded-xl px-2.5 py-1.5 shadow-lg whitespace-nowrap"
          style={{
            left: Math.min(Math.max(hovered.x, 70), width - 70),
            top: Math.max(hovered.y - 10, 32),
          }}
        >
          <div className="font-bold">
            {hovered.rec.studentName}
            {hovered.rec.className ? ` (${hovered.rec.className})` : ''}
          </div>
          <div className="text-emerald-300">
            {hovered.score10}/10 điểm ({hovered.rec.score}/{hovered.rec.totalQuestions} câu)
          </div>
        </div>
      )}
    </div>
  );
};

export function buildUnitPerformanceData(
  questions: Array<{ id: number; unitNumber: number }>,
  results: Record<number, { grade?: string }>
): UnitPerformanceDatum[] {
  const map = new Map<number, { correct: number; total: number }>();
  questions.forEach((q) => {
    const entry = map.get(q.unitNumber) ?? { correct: 0, total: 0 };
    entry.total += 1;
    if (results[q.id]?.grade === 'correct') entry.correct += 1;
    map.set(q.unitNumber, entry);
  });

  return Array.from(map.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([unitNumber, st]) => {
      const info = UNITS.find((u) => u.unitNumber === unitNumber);
      return {
        unitNumber,
        unitLabel: info ? info.unit : `Unit ${unitNumber}`,
        unitTitle: info ? info.title : '',
        correct: st.correct,
        total: st.total,
        percent: st.total > 0 ? Math.round((st.correct / st.total) * 100) : 0,
      };
    });
}
