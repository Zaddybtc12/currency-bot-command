
-- Security hardening: bot state and configuration changes
-- must go through authenticated server functions.

REVOKE UPDATE, DELETE
ON TABLE public.bots
FROM authenticated;

-- Authenticated users retain their existing INSERT permissions.
-- Trusted server-side operations using service_role remain available.
