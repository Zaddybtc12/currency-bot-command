-- Allow the current Gold strategy while retaining legacy strategy values.
-- Keep the status constraint compatible with the bot lifecycle used by the app.
ALTER TABLE public.bots DROP CONSTRAINT IF EXISTS bots_strategy_check;
ALTER TABLE public.bots
  ADD CONSTRAINT bots_strategy_check
  CHECK (strategy IN ('gold_confluence', 'sma_cross', 'rsi_reversion', 'breakout'));

ALTER TABLE public.bots DROP CONSTRAINT IF EXISTS bots_status_check;
ALTER TABLE public.bots
  ADD CONSTRAINT bots_status_check
  CHECK (status IN ('running', 'paused', 'stopped', 'deleted'));
