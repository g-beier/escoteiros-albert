import { ForecastScreen, type ForecastSearch } from "@/components/associates/attendance/forecast-screen";

export default function ForecastPage({ searchParams }: { searchParams: ForecastSearch }) {
  return <ForecastScreen searchParams={searchParams} />;
}
