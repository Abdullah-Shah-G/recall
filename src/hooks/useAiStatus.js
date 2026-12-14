import { useEffect, useState } from "react";
import { onModelProgress } from "../ai/embeddings";
import { getIndexStatus, subscribeIndexStatus } from "../ai/indexer";

export function useIndexStatus() {
  const [status, setStatus] = useState(getIndexStatus);

  useEffect(() => subscribeIndexStatus(setStatus), []);

  return status;
}

export function useModelProgress() {
  const [progress, setProgress] = useState(null);

  useEffect(() => onModelProgress(setProgress), []);

  return progress;
}
