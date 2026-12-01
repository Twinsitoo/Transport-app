-- =====================================================================
-- 0001 · Types énumérés
-- =====================================================================

create type public.user_role as enum ('admin', 'exploitant', 'chauffeur', 'commercial_vo');

-- CRM
create type public.client_type as enum ('b2b', 'b2c');
create type public.client_category as enum ('concession', 'loueur', 'garage', 'particulier', 'marchand', 'autre');
create type public.supplier_category as enum ('garage', 'carrossier', 'controle_technique', 'encheres', 'transporteur', 'nettoyage', 'autre');

-- Flotte
create type public.driver_status as enum ('actif', 'inactif');
create type public.truck_type as enum ('plateau', 'porte_voitures', 'fourgon');
create type public.truck_status as enum ('disponible', 'en_mission', 'maintenance', 'hors_service');
create type public.document_entity as enum ('driver', 'truck', 'vehicle', 'client', 'supplier', 'mission', 'company');
create type public.absence_reason as enum ('conges', 'maladie', 'formation', 'autre');

-- Transport
create type public.transport_type as enum ('plateau', 'porte_voitures', 'chauffeur');
create type public.request_source as enum ('public', 'interne');
create type public.request_status as enum ('nouvelle', 'devis_envoye', 'acceptee', 'refusee', 'convertie');
create type public.mission_status as enum (
  'devis', 'confirmee', 'planifiee', 'enlevee', 'en_transit', 'livree', 'facturee', 'annulee'
);
create type public.report_kind as enum ('enlevement', 'livraison');

-- Véhicules d'occasion
create type public.vehicle_status as enum (
  'repere', 'achete', 'en_preparation', 'en_vente', 'reserve', 'vendu', 'livre'
);
create type public.energy_type as enum ('essence', 'diesel', 'hybride', 'hybride_rechargeable', 'electrique', 'gpl', 'autre');
create type public.gearbox_type as enum ('manuelle', 'automatique');
create type public.cost_category as enum (
  'transport', 'reparation', 'carrosserie', 'pneumatiques', 'controle_technique', 'nettoyage', 'administratif', 'autre'
);

-- Facturation
create type public.vat_regime as enum ('normal', 'marge');
create type public.quote_status as enum ('brouillon', 'envoye', 'accepte', 'refuse', 'expire');
create type public.invoice_kind as enum ('transport', 'vente_vo', 'autre');
create type public.invoice_status as enum ('brouillon', 'envoyee', 'payee', 'en_retard', 'annulee');
create type public.payment_method as enum ('virement', 'carte', 'cheque', 'especes', 'prelevement', 'autre');

-- Automatisations
create type public.run_status as enum ('success', 'error');
