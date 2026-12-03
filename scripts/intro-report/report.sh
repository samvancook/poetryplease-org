#!/usr/bin/env bash
# Read-only Swipe intro report from the GA4 BigQuery export (poetry-please.analytics_460570535).
# Prints aggregate counts only (this repository's logs are public): no ids, no emails.
# Needs BigQuery read on poetry-please (the deploy workflow identity is not available for this). Usage: SINCE=20261123 bash report.sh
set -euo pipefail
DS='`poetry-please.analytics_460570535.events_*`'
SINCE="${SINCE:-20261123}"
q() { echo; echo "### $1"; bq query --quiet --use_legacy_sql=false --project_id=poetry-please --format=pretty --max_rows=200 "$2"; }

P="(SELECT COALESCE(value.string_value, CAST(value.int_value AS STRING)) FROM UNNEST(event_params) WHERE key = %s)"
UP="(SELECT value.string_value FROM UNNEST(user_properties) WHERE key = 'intro_variant')"
param() { printf "$P" "'$1'"; }

q "Intro plays by day: test = the random 10/10/80 split, link = an ?intro= or /intros link" "
SELECT event_date AS day,
  IF($UP = $(param intro_variant), 'test', 'link') AS how_reached,
  COUNT(*) AS plays, COUNT(DISTINCT user_pseudo_id) AS devices
FROM $DS WHERE _TABLE_SUFFIX >= '$SINCE' AND event_name = 'intro_shown'
GROUP BY 1, 2 ORDER BY 1, 2"

q "Intro plays by machine" "
SELECT $(param intro_variant) AS machine, IF($UP = $(param intro_variant), 'test', 'link') AS how_reached,
  COUNT(*) AS plays, COUNT(DISTINCT user_pseudo_id) AS devices
FROM $DS WHERE _TABLE_SUFFIX >= '$SINCE' AND event_name = 'intro_shown'
GROUP BY 1, 2 ORDER BY 2, 3 DESC"

q "Who saw it: device, system, country (plays)" "
SELECT device.category AS device, device.operating_system AS system, geo.country AS country,
  IF($UP = $(param intro_variant), 'test', 'link') AS how_reached,
  COUNT(*) AS plays, COUNT(DISTINCT user_pseudo_id) AS devices
FROM $DS WHERE _TABLE_SUFFIX >= '$SINCE' AND event_name = 'intro_shown'
GROUP BY 1, 2, 3, 4 ORDER BY 5 DESC LIMIT 40"

q "Wording versions since 28 Nov (intro_copy)" "
SELECT $(param intro_copy) AS wording, IF($UP = $(param intro_variant), 'test', 'link') AS how_reached,
  COUNT(*) AS plays, COUNT(DISTINCT user_pseudo_id) AS devices
FROM $DS WHERE _TABLE_SUFFIX >= '20261128' AND event_name = 'intro_shown'
GROUP BY 1, 2 ORDER BY 2, 1"

q "How intros ended (start = tapped Start reading, skip = Skip intro, auto = closed itself)" "
SELECT $(param intro_variant) AS machine, $(param how) AS how_ended, COUNT(*) AS n,
  ROUND(AVG(SAFE_CAST($(param ms) AS INT64)) / 1000, 1) AS avg_seconds
FROM $DS WHERE _TABLE_SUFFIX >= '$SINCE' AND event_name = 'intro_done'
GROUP BY 1, 2 ORDER BY 1, 3 DESC"

q "Wording vs what happened next (since 28 Nov): votes by the same device after its intro" "
WITH shown AS (
  SELECT user_pseudo_id, $(param intro_copy) AS wording, MIN(event_timestamp) AS at
  FROM $DS WHERE _TABLE_SUFFIX >= '20261128' AND event_name = 'intro_shown' GROUP BY 1, 2),
votes AS (SELECT user_pseudo_id, event_timestamp FROM $DS WHERE _TABLE_SUFFIX >= '20261128' AND event_name = 'vote')
SELECT s.wording, COUNT(DISTINCT s.user_pseudo_id) AS devices,
  COUNT(DISTINCT IF(v.user_pseudo_id IS NOT NULL, s.user_pseudo_id, NULL)) AS devices_that_voted,
  COUNT(v.event_timestamp) AS votes
FROM shown s LEFT JOIN votes v ON v.user_pseudo_id = s.user_pseudo_id AND v.event_timestamp > s.at
GROUP BY 1 ORDER BY 1"

q "Test groups (random split, signed-out plain Swipe visits): reading after assignment" "
WITH grp AS (
  SELECT user_pseudo_id, ANY_VALUE($UP) AS grp FROM $DS
  WHERE _TABLE_SUFFIX >= '$SINCE' AND $UP IS NOT NULL GROUP BY 1),
ev AS (
  SELECT user_pseudo_id, event_name, event_date,
    SAFE_CAST($(param engagement_time_msec) AS INT64) AS eng
  FROM $DS WHERE _TABLE_SUFFIX >= '$SINCE')
SELECT g.grp AS test_group, COUNT(DISTINCT g.user_pseudo_id) AS devices,
  COUNT(DISTINCT IF(e.event_name = 'vote', g.user_pseudo_id, NULL)) AS devices_that_voted,
  COUNTIF(e.event_name = 'vote') AS votes,
  ROUND(SUM(e.eng) / 60000 / COUNT(DISTINCT g.user_pseudo_id), 1) AS minutes_per_device,
  COUNT(DISTINCT IF(e.event_name = 'session_start', CONCAT(g.user_pseudo_id, e.event_date), NULL)) AS device_days
FROM grp g JOIN ev e USING (user_pseudo_id)
GROUP BY 1 ORDER BY 1"

q "Export coverage" "SELECT MIN(_TABLE_SUFFIX) AS first_day, MAX(_TABLE_SUFFIX) AS last_day FROM $DS WHERE _TABLE_SUFFIX >= '$SINCE'"
