"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { POLLING_FALLBACK_INTERVAL_MS, SCENARIO_ID } from "@/lib/constants";
import {
  getBrowserSupabaseClient,
  hasBrowserSupabaseConfig,
} from "@/lib/supabase-browser";
import type { LabStateResponse, RealtimeChannelState } from "@/lib/types";

export interface UseLabSyncReturn {
  labState: LabStateResponse;
  isRefreshing: boolean;
  realtimeState: RealtimeChannelState;
  realtimeDetail: string;
  lastRealtimeEventAt: string | null;
  pollingActive: boolean;
  refreshNow: () => Promise<LabStateResponse | null>;
  reconnectRealtime: () => void;
}

export function useLabSync(initialState: LabStateResponse): UseLabSyncReturn {
  const [labState, setLabState] = useState<LabStateResponse>(initialState);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [realtimeState, setRealtimeState] = useState<RealtimeChannelState>(() =>
    hasBrowserSupabaseConfig() && initialState.configured
      ? "connecting"
      : "unconfigured",
  );
  const [realtimeDetail, setRealtimeDetail] = useState<string>(() =>
    hasBrowserSupabaseConfig() && initialState.configured
      ? "Connecting to Supabase Realtime..."
      : "Waiting for Supabase configuration in .env.local",
  );
  const [lastRealtimeEventAt, setLastRealtimeEventAt] = useState<string | null>(
    null,
  );
  const [reconnectEpoch, setReconnectEpoch] = useState(0);

  const mountedRef = useRef(true);
  const inFlightRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const refreshNow = useCallback(async (): Promise<LabStateResponse | null> => {
    if (inFlightRef.current) return null;
    inFlightRef.current = true;
    setIsRefreshing(true);

    try {
      const response = await fetch("/api/lab/state", {
        method: "GET",
        cache: "no-store",
      });
      const data = (await response.json()) as LabStateResponse;
      if (mountedRef.current) {
        setLabState(data);
      }
      return data;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to refresh lab state";
      if (mountedRef.current) {
        setLabState((prev) => ({
          ...prev,
          connected: false,
          checkedAt: new Date().toISOString(),
          error: `Network error refreshing state: ${message}`,
        }));
      }
      return null;
    } finally {
      inFlightRef.current = false;
      if (mountedRef.current) {
        setIsRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!hasBrowserSupabaseConfig() || !labState.configured) {
      setRealtimeState("unconfigured");
      setRealtimeDetail("Waiting for Supabase configuration in .env.local");
      return;
    }

    const client = getBrowserSupabaseClient();
    if (!client) {
      setRealtimeState("unconfigured");
      setRealtimeDetail("Browser Supabase client unavailable");
      return;
    }

    let isSubscribed = false;
    let disposed = false;

    setRealtimeState("connecting");
    setRealtimeDetail("Subscribing to shared vulnerability status...");

    const channelName = `cyberlab-victim-${SCENARIO_ID}-${reconnectEpoch}`;
    const channel = client
      .channel(channelName)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "lab_vulnerabilities",
          filter: `scenario_id=eq.${SCENARIO_ID}`,
        },
        () => {
          if (disposed) return;
          setLastRealtimeEventAt(new Date().toISOString());
          void refreshNow();
        },
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "lab_remediations",
          filter: `scenario_id=eq.${SCENARIO_ID}`,
        },
        () => {
          if (disposed) return;
          setLastRealtimeEventAt(new Date().toISOString());
          void refreshNow();
        },
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "lab_events",
          filter: `scenario_id=eq.${SCENARIO_ID}`,
        },
        () => {
          if (disposed) return;
          setLastRealtimeEventAt(new Date().toISOString());
          void refreshNow();
        },
      )
      .subscribe((status) => {
        if (disposed) return;

        if (status === "SUBSCRIBED") {
          isSubscribed = true;
          setRealtimeState("subscribed");
          setRealtimeDetail(
            "Realtime subscribed (lab_vulnerabilities, lab_remediations, lab_events)",
          );
        } else if (
          status === "CHANNEL_ERROR" ||
          status === "TIMED_OUT" ||
          status === "CLOSED"
        ) {
          isSubscribed = false;
          setRealtimeState("polling_fallback");
          setRealtimeDetail(
            `Realtime ${status.toLowerCase()} — automatic 7s polling fallback active`,
          );
        }
      });

    const fallbackWatchdog = window.setTimeout(() => {
      if (!disposed && !isSubscribed) {
        setRealtimeState("polling_fallback");
        setRealtimeDetail(
          "Realtime slow to connect — automatic 7s polling fallback active",
        );
      }
    }, 6000);

    return () => {
      disposed = true;
      window.clearTimeout(fallbackWatchdog);
      void client.removeChannel(channel);
    };
  }, [labState.configured, reconnectEpoch, refreshNow]);

  const pollingActive =
    labState.configured &&
    (realtimeState === "polling_fallback" ||
      realtimeState === "disconnected");

  useEffect(() => {
    if (!pollingActive) return;

    const timer = window.setInterval(() => {
      void refreshNow();
    }, POLLING_FALLBACK_INTERVAL_MS);

    return () => {
      window.clearInterval(timer);
    };
  }, [pollingActive, refreshNow]);

  const reconnectRealtime = useCallback(() => {
    setReconnectEpoch((epoch) => epoch + 1);
    void refreshNow();
  }, [refreshNow]);

  return {
    labState,
    isRefreshing,
    realtimeState,
    realtimeDetail,
    lastRealtimeEventAt,
    pollingActive,
    refreshNow,
    reconnectRealtime,
  };
}
