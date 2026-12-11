-- Expand bot constraints to support the current Gold-only paper bot.
-- Preserve any legacy values already stored in production before adding the new values.
DO $$
DECLARE
  allowed_statuses text[];
  allowed_strategies text[];
BEGIN
  SELECT COALESCE(array_agg(DISTINCT status), ARRAY[]::text[])
    INTO allowed_statuses
    FROM public.bots
    WHERE status IS NOT NULL;

  SELECT COALESCE(array_agg(DISTINCT strategy), ARRAY[]::text[])
    INTO allowed_strategies
    FROM public.bots
    WHERE strategy IS NOT NULL;

  allowed_statuses := ARRAY(
    SELECT DISTINCT value
    FROM unnest(allowed_statuses || ARRAY['running', 'paused', 'stopped', 'deleted']::text[]) AS value
  );

  allowed_strategies := ARRAY(
    SELECT DISTINCT value
    FROM unnest(allowed_strategies || ARRAY['gold_confluence', 'sma_cross', 'rsi_reversion', 'breakout']::text[]) AS value
  );

  ALTER TABLE public.bots DROP CONSTRAINT IF EXISTS bots_status_check;
  ALTER TABLE public.bots
    ADD CONSTRAINT bots_status_check
    CHECK (status = ANY (allowed_statuses));

  ALTER TABLE public.bots DROP CONSTRAINT IF EXISTS bots_strategy_check;
  ALTER TABLE public.bots
    ADD CONSTRAINT bots_strategy_check
    CHECK (strategy = ANY (allowed_strategies));
END $$;
