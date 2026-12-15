-- RLS: as políticas comparam group_id com os grupos do usuário calculados uma vez por consulta (my_group_ids,
-- quarantined_associate_ids), em vez de chamar can_read_*(group_id) e associate_quarantined(...) em cada linha.
-- Mesmas regras. Idempotente; o schema.sql já traz o mesmo. Aplicar como dono: local `psql -f`, Azure
-- `node scripts/maintenance.mjs apply <arquivo>`.
begin;

CREATE OR REPLACE FUNCTION public.my_group_ids(p_check text) RETURNS uuid[]
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce(array_agg(m.group_id), '{}'::uuid[])
  from public.memberships m
  where m.user_id = auth.uid() and case p_check
    when 'read_finance' then public.can_read_finance(m.group_id)
    when 'read_tasks' then public.can_read_tasks(m.group_id)
    when 'read_associates' then public.can_read_associates(m.group_id)
    when 'read_inventory' then public.can_read_inventory(m.group_id)
    when 'edit_group' then public.can_edit_group(m.group_id)
    when 'member' then true
  end;
$$;

CREATE OR REPLACE FUNCTION public.quarantined_associate_ids() RETURNS uuid[]
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce(array_agg(a.id), '{}'::uuid[])
  from public.associates a
  where a.deletion_due_on is not null
    and a.group_id in (select m.group_id from public.memberships m where m.user_id = auth.uid());
$$;

REVOKE ALL ON FUNCTION public.my_group_ids(p_check text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.my_group_ids(p_check text) TO authenticated;
REVOKE ALL ON FUNCTION public.quarantined_associate_ids() FROM PUBLIC;
GRANT ALL ON FUNCTION public.quarantined_associate_ids() TO authenticated;

DROP POLICY IF EXISTS "associates readers read life events" ON public.associate_life_events;
CREATE POLICY "associates readers read life events" ON public.associate_life_events FOR SELECT USING (((group_id = ANY (( SELECT public.my_group_ids('read_associates'::text) AS my_group_ids)::uuid[])) AND ((associate_id IS NULL) OR (NOT (associate_id = ANY (( SELECT public.quarantined_associate_ids() AS quarantined_associate_ids)::uuid[]))))));
DROP POLICY IF EXISTS "associates readers read life exclusions" ON public.associate_life_exclusions;
CREATE POLICY "associates readers read life exclusions" ON public.associate_life_exclusions FOR SELECT USING (((group_id = ANY (( SELECT public.my_group_ids('read_associates'::text) AS my_group_ids)::uuid[])) AND ((associate_id IS NULL) OR (NOT (associate_id = ANY (( SELECT public.quarantined_associate_ids() AS quarantined_associate_ids)::uuid[]))))));
DROP POLICY IF EXISTS "associates readers read life periods" ON public.associate_life_periods;
CREATE POLICY "associates readers read life periods" ON public.associate_life_periods FOR SELECT USING (((group_id = ANY (( SELECT public.my_group_ids('read_associates'::text) AS my_group_ids)::uuid[])) AND ((associate_id IS NULL) OR (NOT (associate_id = ANY (( SELECT public.quarantined_associate_ids() AS quarantined_associate_ids)::uuid[]))))));
DROP POLICY IF EXISTS "associates readers read stars" ON public.associate_stars;
CREATE POLICY "associates readers read stars" ON public.associate_stars FOR SELECT USING (((group_id = ANY (( SELECT public.my_group_ids('read_associates'::text) AS my_group_ids)::uuid[])) AND ((associate_id IS NULL) OR (NOT (associate_id = ANY (( SELECT public.quarantined_associate_ids() AS quarantined_associate_ids)::uuid[]))))));
DROP POLICY IF EXISTS "editors read debt accounts" ON public.debt_accounts;
CREATE POLICY "editors read debt accounts" ON public.debt_accounts FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('edit_group'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "editors read debts" ON public.debts;
CREATE POLICY "editors read debts" ON public.debts FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('edit_group'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "finance readers read adult payers" ON public.fee_adult_payers;
CREATE POLICY "finance readers read adult payers" ON public.fee_adult_payers FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_finance'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "finance readers read associates" ON public.associates;
CREATE POLICY "finance readers read associates" ON public.associates FOR SELECT USING (((group_id = ANY (( SELECT public.my_group_ids('read_finance'::text) AS my_group_ids)::uuid[])) AND (deletion_due_on IS NULL)));
DROP POLICY IF EXISTS "finance readers read donation receipt waivers" ON public.donation_receipt_waivers;
CREATE POLICY "finance readers read donation receipt waivers" ON public.donation_receipt_waivers FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_finance'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "finance readers read donation receipts" ON public.donation_receipts;
CREATE POLICY "finance readers read donation receipts" ON public.donation_receipts FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_finance'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "finance readers read donation signatures" ON public.donation_signatures;
CREATE POLICY "finance readers read donation signatures" ON public.donation_signatures FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_finance'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "finance readers read registration settings" ON public.registration_settings;
CREATE POLICY "finance readers read registration settings" ON public.registration_settings FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_finance'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "members read accounts" ON public.accounts;
CREATE POLICY "members read accounts" ON public.accounts FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_finance'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "members read associate functions" ON public.associate_functions;
CREATE POLICY "members read associate functions" ON public.associate_functions FOR SELECT USING (((group_id = ANY (( SELECT public.my_group_ids('read_associates'::text) AS my_group_ids)::uuid[])) AND ((associate_id IS NULL) OR (NOT (associate_id = ANY (( SELECT public.quarantined_associate_ids() AS quarantined_associate_ids)::uuid[]))))));
DROP POLICY IF EXISTS "members read associate movements" ON public.associate_movements;
CREATE POLICY "members read associate movements" ON public.associate_movements FOR SELECT USING (((group_id = ANY (( SELECT public.my_group_ids('read_associates'::text) AS my_group_ids)::uuid[])) AND ((associate_id IS NULL) OR (NOT (associate_id = ANY (( SELECT public.quarantined_associate_ids() AS quarantined_associate_ids)::uuid[]))))));
DROP POLICY IF EXISTS "members read associate moves" ON public.associate_moves;
CREATE POLICY "members read associate moves" ON public.associate_moves FOR SELECT USING (((group_id = ANY (( SELECT public.my_group_ids('read_associates'::text) AS my_group_ids)::uuid[])) AND ((associate_id IS NULL) OR (NOT (associate_id = ANY (( SELECT public.quarantined_associate_ids() AS quarantined_associate_ids)::uuid[]))))));
DROP POLICY IF EXISTS "members read associates" ON public.associates;
CREATE POLICY "members read associates" ON public.associates FOR SELECT USING (((group_id = ANY (( SELECT public.my_group_ids('read_associates'::text) AS my_group_ids)::uuid[])) AND (deletion_due_on IS NULL)));
DROP POLICY IF EXISTS "members read categories" ON public.categories;
CREATE POLICY "members read categories" ON public.categories FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_finance'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "members read control item audiences" ON public.control_item_audiences;
CREATE POLICY "members read control item audiences" ON public.control_item_audiences FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_associates'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "members read control items" ON public.control_items;
CREATE POLICY "members read control items" ON public.control_items FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_associates'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "members read control statuses" ON public.control_statuses;
CREATE POLICY "members read control statuses" ON public.control_statuses FOR SELECT USING (((group_id = ANY (( SELECT public.my_group_ids('read_associates'::text) AS my_group_ids)::uuid[])) AND ((associate_id IS NULL) OR (NOT (associate_id = ANY (( SELECT public.quarantined_associate_ids() AS quarantined_associate_ids)::uuid[]))))));
DROP POLICY IF EXISTS "members read entries" ON public.ledger_entries;
CREATE POLICY "members read entries" ON public.ledger_entries FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_finance'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "members read entry attachments" ON public.entry_attachments;
CREATE POLICY "members read entry attachments" ON public.entry_attachments FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_finance'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "members read fee associate prices" ON public.fee_associate_prices;
CREATE POLICY "members read fee associate prices" ON public.fee_associate_prices FOR SELECT USING (((group_id = ANY (( SELECT public.my_group_ids('read_finance'::text) AS my_group_ids)::uuid[])) AND ((associate_id IS NULL) OR (NOT (associate_id = ANY (( SELECT public.quarantined_associate_ids() AS quarantined_associate_ids)::uuid[]))))));
DROP POLICY IF EXISTS "members read fee exemptions" ON public.fee_exemptions;
CREATE POLICY "members read fee exemptions" ON public.fee_exemptions FOR SELECT USING (((group_id = ANY (( SELECT public.my_group_ids('read_finance'::text) AS my_group_ids)::uuid[])) AND ((associate_id IS NULL) OR (NOT (associate_id = ANY (( SELECT public.quarantined_associate_ids() AS quarantined_associate_ids)::uuid[]))))));
DROP POLICY IF EXISTS "members read fee record splits" ON public.fee_record_splits;
CREATE POLICY "members read fee record splits" ON public.fee_record_splits FOR SELECT USING ((EXISTS ( SELECT 1
   FROM public.fee_records r
  WHERE ((r.id = fee_record_splits.fee_record_id) AND (r.group_id = ANY (( SELECT public.my_group_ids('read_finance'::text) AS my_group_ids)::uuid[]))))));
DROP POLICY IF EXISTS "members read fee records" ON public.fee_records;
CREATE POLICY "members read fee records" ON public.fee_records FOR SELECT USING (((group_id = ANY (( SELECT public.my_group_ids('read_finance'::text) AS my_group_ids)::uuid[])) AND ((associate_id IS NULL) OR (NOT (associate_id = ANY (( SELECT public.quarantined_associate_ids() AS quarantined_associate_ids)::uuid[]))))));
DROP POLICY IF EXISTS "members read fee settings" ON public.fee_settings;
CREATE POLICY "members read fee settings" ON public.fee_settings FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_finance'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "members read fee year settings" ON public.fee_year_settings;
CREATE POLICY "members read fee year settings" ON public.fee_year_settings FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_finance'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "members read groups" ON public.groups;
CREATE POLICY "members read groups" ON public.groups FOR SELECT USING ((id = ANY (( SELECT public.my_group_ids('member'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "members read import profiles" ON public.import_profiles;
CREATE POLICY "members read import profiles" ON public.import_profiles FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_finance'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "members read inventory counts" ON public.inventory_counts;
CREATE POLICY "members read inventory counts" ON public.inventory_counts FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_inventory'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "members read inventory families" ON public.inventory_families;
CREATE POLICY "members read inventory families" ON public.inventory_families FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_inventory'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "members read inventory locations" ON public.inventory_locations;
CREATE POLICY "members read inventory locations" ON public.inventory_locations FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_inventory'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "members read inventory lots" ON public.inventory_lots;
CREATE POLICY "members read inventory lots" ON public.inventory_lots FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_inventory'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "members read inventory material positions" ON public.inventory_material_positions;
CREATE POLICY "members read inventory material positions" ON public.inventory_material_positions FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_inventory'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "members read inventory materials" ON public.inventory_materials;
CREATE POLICY "members read inventory materials" ON public.inventory_materials FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_inventory'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "members read inventory movements" ON public.inventory_movements;
CREATE POLICY "members read inventory movements" ON public.inventory_movements FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_inventory'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "members read inventory units" ON public.inventory_units;
CREATE POLICY "members read inventory units" ON public.inventory_units FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_inventory'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "members read memberships" ON public.memberships;
CREATE POLICY "members read memberships" ON public.memberships FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('member'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "members read patrols" ON public.patrols;
CREATE POLICY "members read patrols" ON public.patrols FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('member'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "members read payment methods" ON public.payment_methods;
CREATE POLICY "members read payment methods" ON public.payment_methods FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_finance'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "members read reconciliation links" ON public.reconciliation_links;
CREATE POLICY "members read reconciliation links" ON public.reconciliation_links FOR SELECT USING ((EXISTS ( SELECT 1
   FROM public.statement_lines l
  WHERE ((l.id = reconciliation_links.statement_line_id) AND (l.group_id = ANY (( SELECT public.my_group_ids('read_finance'::text) AS my_group_ids)::uuid[]))))));
DROP POLICY IF EXISTS "members read reconciliation rejections" ON public.reconciliation_rejections;
CREATE POLICY "members read reconciliation rejections" ON public.reconciliation_rejections FOR SELECT USING ((EXISTS ( SELECT 1
   FROM public.statement_lines l
  WHERE ((l.id = reconciliation_rejections.statement_line_id) AND (l.group_id = ANY (( SELECT public.my_group_ids('read_finance'::text) AS my_group_ids)::uuid[]))))));
DROP POLICY IF EXISTS "members read relative links" ON public.relative_links;
CREATE POLICY "members read relative links" ON public.relative_links FOR SELECT USING (((group_id = ANY (( SELECT public.my_group_ids('read_associates'::text) AS my_group_ids)::uuid[])) AND ((associate_id IS NULL) OR (NOT (associate_id = ANY (( SELECT public.quarantined_associate_ids() AS quarantined_associate_ids)::uuid[]))))));
DROP POLICY IF EXISTS "members read relatives" ON public.relatives;
CREATE POLICY "members read relatives" ON public.relatives FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_associates'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "members read sale draws" ON public.entry_sale_draws;
CREATE POLICY "members read sale draws" ON public.entry_sale_draws FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_finance'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "members read sale items" ON public.entry_sale_items;
CREATE POLICY "members read sale items" ON public.entry_sale_items FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_finance'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "members read sections" ON public.sections;
CREATE POLICY "members read sections" ON public.sections FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('member'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "members read splits" ON public.entry_splits;
CREATE POLICY "members read splits" ON public.entry_splits FOR SELECT USING ((EXISTS ( SELECT 1
   FROM public.ledger_entries e
  WHERE ((e.id = entry_splits.entry_id) AND (e.group_id = ANY (( SELECT public.my_group_ids('read_finance'::text) AS my_group_ids)::uuid[]))))));
DROP POLICY IF EXISTS "members read statement imports" ON public.statement_imports;
CREATE POLICY "members read statement imports" ON public.statement_imports FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_finance'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "members read statement lines" ON public.statement_lines;
CREATE POLICY "members read statement lines" ON public.statement_lines FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_finance'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS registration_renewal_read ON public.registration_renewal_reviews;
CREATE POLICY registration_renewal_read ON public.registration_renewal_reviews FOR SELECT TO authenticated USING ((group_id = ANY (( SELECT public.my_group_ids('read_associates'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS revenue_invoice_groups_read ON public.revenue_invoice_groups;
CREATE POLICY revenue_invoice_groups_read ON public.revenue_invoice_groups FOR SELECT TO authenticated USING ((group_id = ANY (( SELECT public.my_group_ids('read_finance'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS revenue_invoices_read ON public.revenue_invoices;
CREATE POLICY revenue_invoices_read ON public.revenue_invoices FOR SELECT TO authenticated USING ((group_id = ANY (( SELECT public.my_group_ids('read_finance'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "tasks readers read display settings" ON public.task_display_settings;
CREATE POLICY "tasks readers read display settings" ON public.task_display_settings FOR SELECT TO authenticated USING ((group_id = ANY (( SELECT public.my_group_ids('read_tasks'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "tasks readers read task_area_members" ON public.task_area_members;
CREATE POLICY "tasks readers read task_area_members" ON public.task_area_members FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_tasks'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "tasks readers read task_areas" ON public.task_areas;
CREATE POLICY "tasks readers read task_areas" ON public.task_areas FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_tasks'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "tasks readers read task_attendance" ON public.task_attendance;
CREATE POLICY "tasks readers read task_attendance" ON public.task_attendance FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_tasks'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "tasks readers read task_checks" ON public.task_checks;
CREATE POLICY "tasks readers read task_checks" ON public.task_checks FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_tasks'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "tasks readers read task_event_alternatives" ON public.task_event_alternatives;
CREATE POLICY "tasks readers read task_event_alternatives" ON public.task_event_alternatives FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_tasks'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "tasks readers read task_event_parts" ON public.task_event_parts;
CREATE POLICY "tasks readers read task_event_parts" ON public.task_event_parts FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_tasks'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "tasks readers read task_event_sections" ON public.task_event_sections;
CREATE POLICY "tasks readers read task_event_sections" ON public.task_event_sections FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_tasks'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "tasks readers read task_events" ON public.task_events;
CREATE POLICY "tasks readers read task_events" ON public.task_events FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_tasks'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "tasks readers read task_organizers" ON public.task_organizers;
CREATE POLICY "tasks readers read task_organizers" ON public.task_organizers FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_tasks'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "tasks readers read task_origins" ON public.task_origins;
CREATE POLICY "tasks readers read task_origins" ON public.task_origins FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_tasks'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "tasks readers read task_people" ON public.task_people;
CREATE POLICY "tasks readers read task_people" ON public.task_people FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_tasks'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "tasks readers read task_plan_months" ON public.task_plan_months;
CREATE POLICY "tasks readers read task_plan_months" ON public.task_plan_months FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_tasks'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "tasks readers read task_plans" ON public.task_plans;
CREATE POLICY "tasks readers read task_plans" ON public.task_plans FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_tasks'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "tasks readers read task_responsible_aliases" ON public.task_responsible_aliases;
CREATE POLICY "tasks readers read task_responsible_aliases" ON public.task_responsible_aliases FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_tasks'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "tasks readers read task_responsibles" ON public.task_responsibles;
CREATE POLICY "tasks readers read task_responsibles" ON public.task_responsibles FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_tasks'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "tasks readers read task_sections" ON public.task_sections;
CREATE POLICY "tasks readers read task_sections" ON public.task_sections FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_tasks'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "tasks readers read task_space_bookings" ON public.task_space_bookings;
CREATE POLICY "tasks readers read task_space_bookings" ON public.task_space_bookings FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_tasks'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "tasks readers read task_spaces" ON public.task_spaces;
CREATE POLICY "tasks readers read task_spaces" ON public.task_spaces FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_tasks'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "tasks readers read task_stages" ON public.task_stages;
CREATE POLICY "tasks readers read task_stages" ON public.task_stages FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_tasks'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "tasks readers read tasks" ON public.tasks;
CREATE POLICY "tasks readers read tasks" ON public.tasks FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_tasks'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "associates readers read youth attendance" ON public.attendance_youth_marks;
CREATE POLICY "associates readers read youth attendance" ON public.attendance_youth_marks FOR SELECT
  USING (((group_id = ANY (( SELECT public.my_group_ids('read_associates'::text) AS my_group_ids)::uuid[])) AND (NOT (associate_id = ANY (( SELECT public.quarantined_associate_ids() AS quarantined_associate_ids)::uuid[])))));
DROP POLICY IF EXISTS "associates readers read section off days" ON public.attendance_section_off;
CREATE POLICY "associates readers read section off days" ON public.attendance_section_off FOR SELECT
  USING ((group_id = ANY (( SELECT public.my_group_ids('read_associates'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "associates readers read attendance sessions" ON public.attendance_sessions;
CREATE POLICY "associates readers read attendance sessions" ON public.attendance_sessions FOR SELECT
  USING ((group_id = ANY (( SELECT public.my_group_ids('read_associates'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "associates readers read adult attendance" ON public.attendance_adult_marks;
CREATE POLICY "associates readers read adult attendance" ON public.attendance_adult_marks FOR SELECT
  USING (((group_id = ANY (( SELECT public.my_group_ids('read_associates'::text) AS my_group_ids)::uuid[])) AND (NOT (associate_id = ANY (( SELECT public.quarantined_associate_ids() AS quarantined_associate_ids)::uuid[])))));
DROP POLICY IF EXISTS "associates readers read attendance periods" ON public.attendance_periods;
CREATE POLICY "associates readers read attendance periods" ON public.attendance_periods FOR SELECT
  USING ((group_id = ANY (( SELECT public.my_group_ids('read_associates'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "associates readers read attendance settings" ON public.attendance_settings;
CREATE POLICY "associates readers read attendance settings" ON public.attendance_settings FOR SELECT
  USING ((group_id = ANY (( SELECT public.my_group_ids('read_associates'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "associates readers read absence acks" ON public.attendance_absence_acks;
CREATE POLICY "associates readers read absence acks" ON public.attendance_absence_acks FOR SELECT
  USING (((group_id = ANY (( SELECT public.my_group_ids('read_associates'::text) AS my_group_ids)::uuid[])) AND (NOT (associate_id = ANY (( SELECT public.quarantined_associate_ids() AS quarantined_associate_ids)::uuid[])))));

commit;
