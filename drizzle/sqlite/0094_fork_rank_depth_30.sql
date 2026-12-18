-- Google asks signed-out searchers to sign in before page 4, so rank checks
-- see at most 30 results. Trackers set deeper would call #31-#100 "not found".
UPDATE `rank_tracking_configs` SET `serp_depth` = 30 WHERE `serp_depth` > 30;
