"use client";

import { Bar, BarChart, CartesianGrid, LabelList, XAxis, YAxis } from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";

export type TopSearchUser = { name: string; searches: number };

const chartConfig = {
  searches: { label: "Пошуків", color: "var(--chart-2)" },
} satisfies ChartConfig;

export default function TopSearchUsersChart({ data }: { data: TopSearchUser[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Топ-10 користувачів за пошуками</CardTitle>
        <CardDescription>Пошуки авто за номером або VIN за весь час. Останній рядок — усі гості разом</CardDescription>
      </CardHeader>
      <CardContent>
        {data.length ? (
          <ChartContainer config={chartConfig} className="h-[360px] w-full">
            <BarChart data={data} layout="vertical" margin={{ left: 8, right: 40 }}>
              <CartesianGrid horizontal={false} />
              <YAxis
                dataKey="name"
                type="category"
                width={160}
                tickLine={false}
                axisLine={false}
              />
              <XAxis type="number" dataKey="searches" allowDecimals={false} hide />
              <ChartTooltip cursor={false} content={<ChartTooltipContent hideLabel={false} />} />
              <Bar dataKey="searches" fill="var(--color-searches)" radius={4}>
                <LabelList dataKey="searches" position="right" className="fill-foreground" />
              </Bar>
            </BarChart>
          </ChartContainer>
        ) : (
          <p className="text-sm text-muted-foreground">Поки немає пошуків</p>
        )}
      </CardContent>
    </Card>
  );
}
