import { useState, useEffect } from "react";
import type { IndustryData, IndustryIndex } from "@/types/data";
import { loadIndustryData, loadIndustryIndex } from "@/lib/dataLoader";

interface UseIndustryDataResult {
  index: IndustryIndex | null;
  data: IndustryData | null;
  loading: boolean;
  error: string | null;
}

export function useIndustryData(industryId: string): UseIndustryDataResult {
  const [index, setIndex] = useState<IndustryIndex | null>(null);
  const [data, setData] = useState<IndustryData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadIndustryIndex()
      .then(setIndex)
      .catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    if (!industryId) return;
    setLoading(true);
    setError(null);

    loadIndustryData(industryId)
      .then((d) => {
        setData(d);
        setLoading(false);
      })
      .catch((e) => {
        setError(e.message);
        setLoading(false);
      });
  }, [industryId]);

  return { index, data, loading, error };
}
