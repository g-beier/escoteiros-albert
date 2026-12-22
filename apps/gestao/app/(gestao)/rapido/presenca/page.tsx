import { ForecastScreen, type ForecastSearch } from "@/components/associates/attendance/forecast-screen";

export default function QuickForecastPage({ searchParams }: { searchParams: ForecastSearch }) {
  return <ForecastScreen searchParams={searchParams} quick />;
}
