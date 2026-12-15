DO $$
DECLARE event_table text; has_conflict boolean;
BEGIN
  FOREACH event_table IN ARRAY ARRAY['delivery_events','submission_events'] LOOP
    EXECUTE format(
      'SELECT EXISTS(SELECT 1 FROM %I WHERE canonical_payload ? ''diagnostic''
        AND canonical_payload->''diagnostic'' <> ''null''::jsonb
        AND (NOT valid_mail_diagnostic(canonical_payload->''diagnostic'')
          OR (canonical_payload->''metadata'' IS NOT NULL
            AND canonical_payload->''metadata'' <> ''null''::jsonb
            AND jsonb_typeof(canonical_payload->''metadata'') <> ''object'')
          OR (canonical_payload#>''{metadata,diagnostic}'' IS NOT NULL
            AND canonical_payload#>''{metadata,diagnostic}'' <> ''null''::jsonb
            AND canonical_payload#>''{metadata,diagnostic}'' IS DISTINCT FROM canonical_payload->''diagnostic''))
        LIMIT 1)', event_table) INTO has_conflict;
    IF has_conflict THEN
      RAISE EXCEPTION 'Event diagnostic conflict or invalid shape in %; migration requires explicit data reconciliation', event_table;
    END IF;
    EXECUTE format(
      'UPDATE %I SET canonical_payload =
        CASE WHEN canonical_payload->''diagnostic'' IS NULL OR canonical_payload->''diagnostic'' = ''null''::jsonb
          THEN canonical_payload-''diagnostic''
          ELSE jsonb_set(canonical_payload-''diagnostic'',''{metadata}'',
            COALESCE(NULLIF(canonical_payload->''metadata'',''null''::jsonb),''{}''::jsonb)
            || jsonb_build_object(''diagnostic'',canonical_payload->''diagnostic''))
        END WHERE canonical_payload ? ''diagnostic''', event_table);
  END LOOP;
END $$;
