import { useWorkspaceActions } from '../lib/useWorkspaceActions';
import { useAssessmentRounds } from '../lib/useAssessmentRounds';
import { KIND_AREAS, useCustomerRecord } from '../lib/useCustomerRecord';
import { SelectedCustomerRecord } from '../components/SelectedCustomerRecord';
import { lazy, Suspense, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api, getAuthIsAdmin, getAuthSalesRole } from '../lib/api';
import { ws } from '../lib/websocket';
import { UseCase, Customer, AssessmentType } from '../types/use_case';
import { AI_SCORING_REQUIRES_AI_ASSESSMENT } from '../lib/assessmentLabels';
import { CustomerHeader } from '../components/CustomerHeader';
import { CustomerAliasesField } from '../components/CustomerAliasesField';
import { CustomerSalesTeam } from '../components/CustomerSalesTeam';
import { Dialog, ConfirmDialog, Field, Skeleton, TableSkeleton, toast } from '../components/kit';
import { Breadcrumbs, EmptyState, RowActions, SegmentedNav } from '../components/workspacePrimitives';
import { WORKSPACE_GROUPS, groupOf, type WorkspaceArea } from '../lib/workspaceGroups';
import { CustomerListPager } from '../components/CustomerListPager';
import { PortfolioFilterBar } from '../components/PortfolioFilterBar';
import { activeFilterSummary, filterRows, isFiltered, sortRows } from '../lib/portfolioNav';
import type { NavDefaults, PortfolioNavRow, SortKey } from '../lib/portfolioNav';
import { paginateNav, usePortfolioNavState } from '../lib/usePortfolioNavState';
import { useCustomerArea } from '../lib/useCustomerArea';
import { AlertTriangle, X } from 'lucide-react';

function WorkspaceNavOverflow({ children }: { children: React.ReactNode }) {
  const wrapper = useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = useState(false);
  useEffect(() => {
    const measure = () => setOverflow(Array.from(wrapper.current?.querySelectorAll<HTMLElement>('[role="tablist"]') ?? []).some(bar => bar.scrollWidth > bar.clientWidth));
    measure();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    if (wrapper.current) observer?.observe(wrapper.current);
    window.addEventListener('resize', measure);
    return () => { observer?.disconnect(); window.removeEventListener('resize', measure); };
  }, [children]);
  return <div ref={wrapper}>{children}{overflow && <p data-ui="workspace-scroll-hint" style={{ margin: '0 0 var(--space-3)', color: 'var(--text-muted)', fontSize: 'var(--text-12)' }}>Swipe to see more sections, or use the arrow keys on a tab.</p>}</div>;
}

// Workspace panels load only when their area is opened.
const AssessmentForm = lazy(() => import('../components/AssessmentForm').then(m => ({ default: m.AssessmentForm })));
const UseCaseDetail = lazy(() => import('../components/UseCaseDetail').then(m => ({ default: m.UseCaseDetail })));
const TemplatesPage = lazy(() => import('./TemplatesPage').then(m => ({ default: m.TemplatesPage })));
const BusinessImpact = lazy(() => import('./BusinessImpact').then(m => ({ default: m.BusinessImpact })));
const BulkScore = lazy(() => import('../components/BulkScore').then(m => ({ default: m.BulkScore })));
const DeptComparison = lazy(() => import('../components/DeptComparison').then(m => ({ default: m.DeptComparison })));
const AnalyticsDashboard = lazy(() => import('../components/AnalyticsDashboard').then(m => ({ default: m.AnalyticsDashboard })));
const CustomerExport = lazy(() => import('../components/CustomerExport').then(m => ({ default: m.CustomerExport })));
const CustomerProjections = lazy(() => import('../components/CustomerProjections').then(m => ({ default: m.CustomerProjections })));
const CustomerKnowledgeBrowser = lazy(() => import('../components/CustomerKnowledgeBrowser').then(m => ({ default: m.CustomerKnowledgeBrowser })));
const TechnologyInventory = lazy(() => import('../components/TechnologyInventory').then(m => ({ default: m.TechnologyInventory })));
const SalesNotes = lazy(() => import('../components/SalesNotes').then(m => ({ default: m.SalesNotes })));
const ContactsPanel = lazy(() => import('../components/ContactsPanel').then(m => ({ default: m.ContactsPanel })));
const DeepIngestPanel = lazy(() => import('../components/DeepIngestPanel').then(m => ({ default: m.DeepIngestPanel })));
const ActivitiesPanel = lazy(() => import('../components/ActivitiesPanel').then(m => ({ default: m.ActivitiesPanel })));
const TasksPanel = lazy(() => import('../components/TasksPanel').then(m => ({ default: m.TasksPanel })));
const AccountBriefPanel = lazy(() => import('../components/AccountBriefPanel').then(m => ({ default: m.AccountBriefPanel })));
const AccountTimelinePanel = lazy(() => import('../components/AccountTimelinePanel').then(m => ({ default: m.AccountTimelinePanel })));
const AccountSearchPanel = lazy(() => import('../components/AccountSearchPanel'));
const AccountStrategyPanel = lazy(() => import('../components/AccountStrategyPanel').then(m => ({ default: m.AccountStrategyPanel })));
const AccountOverview = lazy(() => import('../components/AccountOverview').then(m => ({ default: m.AccountOverview })));
const IntelligencePanels = lazy(() => import('../components/AccountOverview').then(m => ({ default: m.IntelligencePanels })));
const CustomerIntelligenceConstellation = lazy(() => import('../components/CustomerIntelligenceConstellation').then(m => ({ default: m.CustomerIntelligenceConstellation })));
const CustomerTeam = lazy(() => import('../components/CustomerTeam').then(m => ({ default: m.CustomerTeam })));
const SalesEvaluation = lazy(() => import('../components/SalesEvaluation').then(m => ({ default: m.SalesEvaluation })));
const DepartmentManager = lazy(() => import('../components/DepartmentManager').then(m => ({ default: m.DepartmentManager })));
const OpportunitiesPanel = lazy(() => import('../components/OpportunitiesPanel').then(m => ({ default: m.OpportunitiesPanel })));
const DealsPanel = lazy(() => import('../components/DealsPanel').then(m => ({ default: m.DealsPanel })));
const CustomerPipeline = lazy(() => import('../components/CustomerPipeline').then(m => ({ default: m.CustomerPipeline })));
const CustomerRedHatOpportunities = lazy(() => import('../components/CustomerRedHatOpportunities').then(m => ({ default: m.CustomerRedHatOpportunities })));
const CustomerRvTools = lazy(() => import('../components/CustomerRvTools').then(m => ({ default: m.CustomerRvTools })));

const ThirdPartyServices = lazy(() => import('../components/ThirdPartyServices'));

// the My Customers side list defaults to A–Z (client-side over
// the complete authorized list; 'newest' stays = payload order). The default
// state serializes to no nav params.
const SIDE_LIST_NAV_DEFAULTS: NavDefaults = { defaultSort: { sort: 'name', dir: 'asc' } };
const SIDE_LIST_SORT_KEYS: readonly SortKey[] = ['name', 'newest', 'vertical', 'branch', 'owner'];

// UX-35: at <=900px the customer master list collapses into a drawer.
// matchMedia is absent in some test environments; treat that as desktop.
const NARROW_QUERY = '(max-width: 900px)';
function useNarrowViewport(): boolean {
  const query = typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(NARROW_QUERY) : null;
  const [narrow, setNarrow] = useState(() => query?.matches ?? false);
  useEffect(() => {
    if (!query) return;
    const onChange = () => setNarrow(query.matches);
    onChange();
    query.addEventListener?.('change', onChange);
    return () => query.removeEventListener?.('change', onChange);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return narrow;
}
type SideListRow = PortfolioNavRow & { source: Customer };

interface DepartmentObject {
  id: number;
  name: string;
  use_case_count: number;
}

interface CustomerDashboardProps {
  onNavigate: (view: string) => void;
  onEditUseCase?: (useCase: UseCase) => void;
  // (F1): cross-view handoff — the parent (Home) receives the
  // locally-selected use case when the detail tab opens the scoring
  // dashboard / drill-down / comments, so those views render for THAT
  // use case (the pre-fix behavior navigated without a selection:
  // dead-end, or the auto-selected first accessible use case).
  onOpenScoring?: (useCase: UseCase) => void;
  onOpenDrilldown?: (useCase: UseCase) => void;
  onOpenComments?: (useCase: UseCase) => void;
  // F5: in-page customer selection is synced to the URL (?customer=)
  // by the parent (Home) — called with the selected name (or null when
  // cleared) so refresh / Back / Forward restore the selection.
  onCustomerSelect?: (name: string | null) => void;
  isNewCustomer?: boolean;
  selectedCustomerName?: string | null;
  initialAction?: string | null;
  /** UX-55: the raw ?customer_id= value that resolved to no loaded row
   *  (member-unowned or nonexistent) — renders the explicit unavailable
   *  state instead of the generic "Select a Customer" empty state. */
  unavailableCustomerId?: string | null;
  /** UX-55: dismiss the unavailable state (Back to customer list). */
  onDismissUnavailable?: () => void;
}

export function CustomerDashboard({ onNavigate, onEditUseCase, onOpenScoring, onOpenDrilldown, onOpenComments, onCustomerSelect, isNewCustomer, selectedCustomerName, initialAction, unavailableCustomerId, onDismissUnavailable }: CustomerDashboardProps) {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [customerUseCases, setCustomerUseCases] = useState<UseCase[]>([]);
  const [departmentObjects, setDepartmentObjects] = useState<DepartmentObject[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedUseCase, setSelectedUseCase] = useState<UseCase | null>(null);
  const [newAssessmentOpen, setNewAssessmentOpen] = useState(false);
  const [newAssessmentMode, setNewAssessmentMode] = useState<'template' | 'blank'>('template');
  // the customer workspace navigation is two levels deep
  // a primary area (Overview | Relationships | Pipeline | Intelligence |
  // Value | Team) plus a per-area secondary rail. `area`
  // owns both levels — the detail view is a transient secondary of the
  // current area (use-case rows still open it from any table).
  const [area, setArea, detailId, openCustomerDetail] = useCustomerArea();
  const { data: workspaceActions, error: actionsError, retry: retryActions } = useWorkspaceActions(selectedCustomer?.id);
  const [quickCreate, setQuickCreate] = useState<{ customer: number; target: string; request: number; id?: number } | null>(null);
  const [recordRefresh, setRecordRefresh] = useState(0);
  const workspacePanelId = useId();
  const customerRecord = useCustomerRecord(selectedCustomer?.id, area);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [scoreLoading, setScoreLoading] = useState(false);
  const [showNewCustomerForm, setShowNewCustomerForm] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newCustomerDesc, setNewCustomerDesc] = useState('');
  const [newCustomerVertical, setNewCustomerVertical] = useState('');
  const [editVertical, setEditVertical] = useState('');
  const [verticals, setVerticals] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);
  const [userRole, setUserRole] = useState<string>('member');
  const [userAccess, setUserAccess] = useState<boolean>(false);
  const [userLoading, setUserLoading] = useState(true);
  const [userAccessError, setUserAccessError] = useState(false);
  const [accessCustomer, setAccessCustomer] = useState<string | null>(null);
  const [accessRetry, setAccessRetry] = useState(0);
  const accessCheckSeq = useRef(0);
  const { assessments, roundsLoading, roundsLoadError, loadAssessments } = useAssessmentRounds(selectedCustomer?.name);
  const [newRoundName, setNewRoundName] = useState('');
  // the round type is an explicit choice — null until the
  // user picks one (no silent default in the UI). Purpose is optional.
  const [newRoundType, setNewRoundType] = useState<AssessmentType | null>(null);
  const [newRoundPurpose, setNewRoundPurpose] = useState('');
  const [roundsBusy, setRoundsBusy] = useState(false);
  const [editDescription, setEditDescription] = useState('');
  const [mutationBusy, setMutationBusy] = useState(false);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [mutationStatus, setMutationStatus] = useState<string | null>(null);
  // F12: round create/archive failures are a local, inline error in
  // the Assessment Rounds card — not the view-level load error (which used
  // to unmount the whole dashboard for a page reload).
  const [roundError, setRoundError] = useState<string | null>(null);
  // direct use-case add/remove from the Overview. The backend CRUD +
  // junction authorization already exist (/api/use-cases/); these hold the
  // missing frontend affordance's state.
  const [showNewUcForm, setShowNewUcForm] = useState(false);
  const [newUcTitle, setNewUcTitle] = useState('');
  const [newUcDesc, setNewUcDesc] = useState('');
  const [newUcDept, setNewUcDept] = useState('');
  const [newUcStatus, setNewUcStatus] = useState('draft');
  const [deleteUseCase, setDeleteUseCase] = useState<UseCase | null>(null);
  const [ucBusy, setUcBusy] = useState(false);
  const [ucError, setUcError] = useState<string | null>(null);
  const [ucStatus, setUcStatus] = useState<string | null>(null);
  // UX-58: round filter for the Use Cases table (null = all rounds). The
  // round rows' "Review round" action and the active-round card set it;
  // the generic "Review customer use cases" link clears it; switching
  // customers resets it.
  const [ucRoundFilter, setUcRoundFilter] = useState<number | null>(null);
  const visibleUseCases = ucRoundFilter == null
    ? customerUseCases
    : customerUseCases.filter((uc) => uc.assessment_id === ucRoundFilter);
  // UX-58: open the Use Cases area scoped to a round (null = all rounds).
  const openUseCases = (roundId: number | null) => {
    setUcRoundFilter(roundId);
    setArea('use-cases');
  };
  // account management (Edit Customer /
  // Departments / Remove Customer) lives in the header settings menu, not
  // in the tab model — `settingsDialog` holds the transient destination
  // (null = none). `edit` / `remove` remain valid deep-link targets from
  // MyDashboard (rendered as this overlay, never as nav areas).
  const [settingsDialog, setSettingsDialog] = useState<'edit' | 'remove' | null>(null);
  const appliedAction = useRef<string | null>(null);
  const canManageCustomer = getAuthIsAdmin() || userRole === 'owner';
  // Aliases: owner or admin PLUS sales_admin (the alias section is
  // import-matching metadata the sales admin manages;
  // mirrors the backend gate exactly). Separate from canManageCustomer —
  // the sales admin must NOT gain use-case delete etc. from this.
  const canManageAliases = canManageCustomer || getAuthSalesRole() === 'sales_admin';
  // UX-56: every non-admin creator produces an admin-reviewed prospect —
  // the same flow sales managers had; members and reps join it. (The
  // creation gate itself lives in Home; auditor/ps_admin never mount the
  // create view, and the backend re-checks at submit.)
  const creatingProspect = !getAuthIsAdmin();
  // role gates mirror the backend authorization exactly:
  // create → owner or member (auditor/none get 403), delete → owner or admin
  // (members get 403 — do not surface a delete they cannot execute).
  const canAddUseCase = workspaceActions?.capabilities.use_case ?? false;
  const canDeleteUseCase = canManageCustomer && canAddUseCase;

  // Prefill the edit form and clear mutation state when the selected
  // customer changes. Keyed on id ONLY (not description): after a Save the
  // description changes too, and a description dep would re-fire this effect
  // and wipe the "saved" confirmation immediately.
  useEffect(() => {
    setEditDescription(selectedCustomer?.description || '');
    setEditVertical(selectedCustomer?.vertical || '');
    setMutationError(null);
    setMutationStatus(null);
    setRoundError(null);
    setNewAssessmentOpen(false);
    setNewRoundType(null);
    setNewRoundPurpose('');
    setSettingsDialog(null);
    setDeleteUseCase(null);
    // UX-58: a stale round filter from another customer must not narrow
    // the new customer's Use Cases table.
    setUcRoundFilter(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- pre-existing dependency list; change only with UI verification
  }, [selectedCustomer?.id]);

  // Transient deep-link action (MyDashboard View/Score/Edit/Remove). Home
  // clears the action on sidebar navigation, which resets the ref; switching
  // customers in-page keeps the last applied action (the sub-view follows the
  // selected customer). Not URL-synced, matching the selectedCustomerName
  // transient pattern.
  //
  // the deep-link targets live under the restructured
  // navigation — bulk-score under the Value group (groupOf in lib/workspaceGroups);
  // edit/remove render inside the Overview area (moved out of the
  // tab model into the header settings menu).
  useEffect(() => {
    if (selectedCustomer && initialAction?.startsWith('deal:') && appliedAction.current !== initialAction) {
      const id = Number(initialAction.slice(5));
      if (Number.isSafeInteger(id) && id > 0) customerRecord.select('deal', id);
      appliedAction.current = initialAction;
      return;
    }
    const allowed = ['overview', 'bulk-score', 'edit', 'remove'];
    if (selectedCustomer && initialAction && allowed.includes(initialAction) && appliedAction.current !== initialAction) {
      // edit/remove are no longer areas — the settings overlay
      // renders them (MyDashboard deep links still resolve here).
      if (initialAction === 'edit' || initialAction === 'remove') {
        setSettingsDialog(initialAction);
        setArea('overview');
      } else {
        setArea(initialAction);
      }
      appliedAction.current = initialAction;
    }
    if (!initialAction) appliedAction.current = null;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- pre-existing dependency list; change only with UI verification
  }, [initialAction, selectedCustomer?.id]);

  useEffect(() => {
    api.listVerticals().then((v) => setVerticals(v.verticals)).catch(() => setVerticals([]));
  }, []);

  const activeRound = assessments.find((a) => a.status === 'active');
  // a use case in a GENERIC round has no AI scoring
  // (the backend 422s it); a NULL assessment_id is legacy → AI (allowed).
  const genericRoundIds = new Set(
    assessments.filter((a) => a.assessment_type === 'generic').map((a) => a.id),
  );
  const isGenericRoundUseCase = (uc: UseCase) =>
    uc.assessment_id != null && genericRoundIds.has(uc.assessment_id);
  // Templates are AI use-case templates: never offered when a generic round
  // is being created or is the active round (it would seed AI content).
  const templatesBlocked = newRoundType === 'generic' || activeRound?.assessment_type === 'generic';

  const handleCreateRound = async () => {
    if (!selectedCustomer || !newRoundName.trim() || !newRoundType) return;
    setRoundsBusy(true);
    setRoundError(null);
    try {
      const purpose = newRoundPurpose.trim();
      await api.createAssessment(selectedCustomer.name, newRoundName.trim(), {
        type: newRoundType,
        ...(purpose ? { purpose } : {}),
      });
      setNewRoundName('');
      setNewRoundType(null);
      setNewRoundPurpose('');
      await loadAssessments();
    } catch (err: any) {
      // F12: inline error in the rounds card (the view stays mounted).
      setRoundError(err?.message || 'Failed to create assessment round');
    } finally {
      setRoundsBusy(false);
    }
  };

  const handleArchiveRound = async (assessmentId: number) => {
    if (!selectedCustomer) return;
    setRoundsBusy(true);
    setRoundError(null);
    try {
      await api.archiveAssessment(selectedCustomer.name, assessmentId);
      await loadAssessments();
    } catch (err: any) {
      // F12: inline error in the rounds card (the view stays mounted).
      setRoundError(err?.message || 'Failed to archive assessment round');
    } finally {
      setRoundsBusy(false);
    }
  };

  useEffect(() => {
    // F5: the prop also tracks IN-PAGE selection (URL-synced) — when the
    // prop change is an echo of an in-page click, selectCustomer has
    // already loaded this customer: skip the redundant refetch.
    if (selectedCustomerName && selectedCustomer?.name === selectedCustomerName) return;
    // If a specific customer name is provided (from MyDashboard), load that customer's data
    if (selectedCustomerName) {
      loadCustomerAndDepartments(selectedCustomerName);
    } else {
      customerLoadSeq.current += 1;
      // Back to the My Customers list: clear the internal selection — the
      // workspace must not keep rendering a stale customer behind the list.
      if (selectedCustomer) {
        setSelectedCustomer(null);
        setCustomerUseCases([]);
        setDepartmentObjects([]);
        setSelectedUseCase(null);
      }
      loadCustomers();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCustomerName]);

  // FE-05: monotonically increasing identity for loadCustomerAndDepartments
  // requests — guards against a late response from a superseded customer.
  const customerLoadSeq = useRef(0);

  const loadCustomerAndDepartments = async (customerName: string) => {
    // FE-05: request-identity guard — a response only commits if the
    // requested customer is STILL the selected one. A late response for a
    // previous customer must not clobber the new customer's content (or
    // error state) while it is loading.
    const seq = ++customerLoadSeq.current;
    setLoading(true);
    setError(null);
    try {
      const [customerData, useCasesData, deptData] = await Promise.all([
        api.getCustomer(customerName),
        api.getCustomerUseCases(customerName),
        api.listDepartments(customerName),
      ]);
      if (seq !== customerLoadSeq.current) return;
      setCustomerUseCases(useCasesData);
      setDepartmentObjects(deptData.map((d: any) => ({
        id: d.id,
        name: d.name,
        use_case_count: d.use_case_count || 0,
      })));
      setSelectedCustomer({
        id: customerData.id,
        name: customerData.name,
        description: customerData.description || '',
        vertical: customerData.vertical ?? null,
        branch: customerData.branch ?? null,
        primary_rep: customerData.primary_rep ?? null,
        manager_name: customerData.manager_name ?? null,
        inside_sales: customerData.inside_sales ?? [],
        sales_ops: customerData.sales_ops ?? [],
        created_at: customerData.created_at,
        updated_at: customerData.updated_at,
        use_case_count: customerData.use_case_count,
        departments: customerData.departments || [],
        total_impact: customerData.total_impact || 0,
      });
    } catch (err) {
      if (seq !== customerLoadSeq.current) return; // superseded — a later load owns the state
      setError(err instanceof Error ? err.message : 'Failed to load customer');
      setSelectedCustomer(null);
      setCustomerUseCases([]);
      setDepartmentObjects([]);
    } finally {
      if (seq === customerLoadSeq.current) setLoading(false);
    }
  };

  useEffect(() => {
    if (isNewCustomer) {
      // UX-56 (was F19): every creator identity reaching this view opens
      // the form — the gate lives in Home (auditor/ps_admin never mount
      // it) and the backend re-checks the effective role at submit.
      setShowNewCustomerForm(true);
    }
  }, [isNewCustomer]);

  // Bug hunt L-6: the customer workspace sets the tab title like every other
  // view ("<Label> · S-A-I-L") — previously the whole workspace (both states)
  // kept the static index title. Restore the previous title on unmount.
  useEffect(() => {
    const previous = document.title;
    document.title = selectedCustomer?.name ? `${selectedCustomer.name} · S-A-I-L` : 'Customers · S-A-I-L';
    return () => { document.title = previous; };
  }, [selectedCustomer?.name]);

  // Auto-select customer when coming from MyDashboard with a customer name
  useEffect(() => {
    if (selectedCustomerName && customers.length > 0 && !selectedCustomer) {
      const customer = customers.find(c => c.name === selectedCustomerName);
      if (customer) {
        selectCustomer(customer);
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- pre-existing dependency list; change only with UI verification
  }, [selectedCustomerName, customers, selectedCustomer]);

  // Reset the new-assessment starter to the template grid when the selected customer changes
  useEffect(() => {
    setNewAssessmentMode('template');
  }, [selectedCustomer]);

  useEffect(() => {
    const seq = ++accessCheckSeq.current;
    if (selectedCustomer?.name) {
      // Fail-closed while the role resolves: a stale 'owner' left over from a
      // previously selected customer must not briefly expose the Edit/Remove
      // surfaces (the backend enforces 403 either way).
      setUserRole('member');
      setAccessCustomer(selectedCustomer.name);
      setUserAccess(false);
      setUserAccessError(false);
      setUserLoading(true);
      api.checkAccess(selectedCustomer.name)
        .then(res => {
          if (seq !== accessCheckSeq.current) return;
          if (res.has_access === true) {
            setUserAccess(true);
            setUserRole(res.permission_level || 'member');
          } else if (res.has_access === false) {
            setUserAccess(false);
          } else {
            setUserAccessError(true);
          }
        })
        .catch(() => {
          if (seq !== accessCheckSeq.current) return;
          setUserAccess(false);
          setUserAccessError(true);
        })
        .finally(() => {
          if (seq === accessCheckSeq.current) setUserLoading(false);
        });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- pre-existing dependency list; change only with UI verification
    return () => { ++accessCheckSeq.current; };
  }, [selectedCustomer?.name, accessRetry]);

  // Resolve the record through the selected customer's authorized list. A
  // foreign or removed ID gets the same unavailable state; stale responses
  // cannot replace a later customer or route.
  useEffect(() => {
    let active = true;
    setSelectedUseCase(null);
    setDetailError(null);
    if (area !== 'detail') { setDetailLoading(false); return () => { active = false; }; }
    if (!detailId) { setDetailLoading(false); setDetailError('Use case not found or unavailable.'); return () => { active = false; }; }
    if (!selectedCustomer || (selectedCustomerName && selectedCustomer.name !== selectedCustomerName)
      || userLoading || accessCustomer !== selectedCustomer.name || !userAccess) {
      setDetailLoading(true);
      return () => { active = false; };
    }
    const customer = selectedCustomer;
    setDetailLoading(true);
    api.getCustomerUseCases(customer.name).then((items) => {
      if (!active) return;
      const found = items.find((item) => item.id === detailId && item.customer_id === customer.id);
      if (found) setSelectedUseCase(found);
      else setDetailError('Use case not found or unavailable.');
    }).catch(() => { if (active) setDetailError('Use case not found or unavailable.'); })
      .finally(() => { if (active) setDetailLoading(false); });
    return () => { active = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- pre-existing dependency list; change only with UI verification
  }, [area, detailId, selectedCustomer?.id, selectedCustomer?.name, selectedCustomerName, userLoading, userAccess, accessCustomer]);

  // F4(d): a WS scoring event for this customer → refresh the use
  // case scores (single list refetch) so a background score completion
  // lands in the table + the open detail without a manual reload; clear
  // the busy state if the score fetch is in flight. The event is a
  // notification row (type + customer_id) — matched on customer_id.
  const scoreLoadingRef = useRef(false);
  useEffect(() => { scoreLoadingRef.current = scoreLoading; }, [scoreLoading]);
  const selectedUseCaseRef = useRef<UseCase | null>(null);
  useEffect(() => { selectedUseCaseRef.current = selectedUseCase; }, [selectedUseCase]);

  useEffect(() => {
    if (!selectedCustomer) return;
    const cust = selectedCustomer;
    const unsubscribe = ws.subscribe('*', (message: { type: string; data: unknown; timestamp: string }) => {
      if (message.type !== 'scoring') return;
      const dataObj = message.data as { customer_id?: number } | undefined;
      if (dataObj?.customer_id != null && dataObj.customer_id !== cust.id) return;
      if (scoreLoadingRef.current) setScoreLoading(false);
      api.getCustomerUseCases(cust.name).then((useCases) => {
        setCustomerUseCases(useCases);
        if (selectedUseCaseRef.current) {
          const refreshed = useCases.find((u) => u.id === selectedUseCaseRef.current?.id);
          if (refreshed) setSelectedUseCase(refreshed);
        }
      }).catch(() => { /* advisory refresh — keep the last known state */ });
    });
    return unsubscribe;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCustomer?.id]);

  const handleCreateCustomer = async () => {
    if (!newCustomerName.trim()) return;
    setCreating(true);
    try {
      const created = await api.createCustomer({ name: newCustomerName.trim(), description: newCustomerDesc.trim() || undefined, vertical: newCustomerVertical || undefined });
      setNewCustomerName('');
      setNewCustomerDesc('');
      setNewCustomerVertical('');
      setShowNewCustomerForm(false);
      await loadCustomers();
      // Land on the new customer instead of leaving the user hunting for it
      // in a 900+ row, paginated list. The list is now newest-first, but
      // selecting it directly is the reliable post-create surface.
      if (created && created.id != null) {
        void selectCustomer(created);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create customer');
    } finally {
      setCreating(false);
    }
  };

  const loadCustomers = async () => {
    try {
      setLoading(true);
      const data = await api.listCustomers();
      setCustomers(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load customers');
    } finally {
      setLoading(false);
    }
  };

  const selectCustomer = async (customer: Customer) => {
    const seq = ++customerLoadSeq.current;
    setCustomerUseCases([]);
    setDepartmentObjects([]);
    setSelectedCustomer(customer);
    setSelectedUseCase(null);
    // F5: sync the in-page selection up (→ Home state → ?customer= URL).
    onCustomerSelect?.(customer.name);
    try {
      const [useCases, deptData] = await Promise.all([
        api.getCustomerUseCases(customer.name),
        api.listDepartments(customer.name),
      ]);
      if (seq !== customerLoadSeq.current) return;
      setCustomerUseCases(useCases);
      setDepartmentObjects(deptData.map((d: any) => ({
        id: d.id,
        name: d.name,
        use_case_count: d.use_case_count || 0,
      })));
    } catch {
      if (seq === customerLoadSeq.current) setCustomerUseCases([]);
    }
  };

  const selectUseCase = (useCase: UseCase) => {
    openCustomerDetail(useCase.id);
  };

  const startNewAssessment = () => {
    setNewAssessmentOpen(true);
    setArea('assessments');
    // We'll create a new assessment form inside the assessments tab
  };

  const saveCustomer = async () => {
    if (!selectedCustomer) return;
    setMutationBusy(true); setMutationError(null); setMutationStatus(null);
    try {
      const updated = await api.updateCustomer(selectedCustomer.name, { description: editDescription, vertical: editVertical });
      setSelectedCustomer({ ...selectedCustomer, description: updated.description || '', vertical: updated.vertical });
      // the edit form is a settings-menu overlay — close it on
      // successful save (the header metadata updates in place).
      setSettingsDialog(null);
      toast('Customer saved.', { tone: 'success' });
    } catch (err) {
      setMutationError(err instanceof Error ? err.message : 'Failed to update customer');
    } finally { setMutationBusy(false); }
  };

  const removeCustomer = async () => {
    if (!selectedCustomer) return;
    // The kit confirmation is the removal guard.
    setMutationBusy(true); setMutationError(null);
    try {
      await api.deleteCustomer(selectedCustomer.name);
      toast('Customer removed.', { tone: 'success' });
      setSettingsDialog(null);
      setSelectedCustomer(null); setCustomerUseCases([]); setDepartmentObjects([]);
      // F5: clear the URL-synced selection (the customer no longer exists).
      onCustomerSelect?.(null);
      // Refresh the left-panel customer list so the removed customer does not
      // linger as a stale row when the Remove sub-view was reached from the
      // in-page list (selectedCustomerName is already null there, so the
      // [selectedCustomerName] reload effect would not fire).
      loadCustomers();
      onNavigate('customers');
    } catch (err) {
      setMutationError(err instanceof Error ? err.message : 'Failed to remove customer');
      setMutationBusy(false);
    }
  };

  // after a use-case add/delete, refresh the list AND the customer
  // aggregate so the "Total Use Cases" KPI (selectedCustomer.use_case_count)
  // and the department counts stay live instead of stale.
  const refreshCustomerData = async () => {
    if (!selectedCustomer) return;
    const [useCasesData, customerData] = await Promise.all([
      api.getCustomerUseCases(selectedCustomer.name),
      api.getCustomer(selectedCustomer.name),
    ]);
    setCustomerUseCases(useCasesData);
    setSelectedCustomer({
      id: customerData.id,
      name: customerData.name,
      description: customerData.description || '',
      vertical: customerData.vertical ?? null,
      branch: customerData.branch ?? null,
      primary_rep: customerData.primary_rep ?? null,
      manager_name: customerData.manager_name ?? null,
      inside_sales: customerData.inside_sales ?? [],
      sales_ops: customerData.sales_ops ?? [],
      created_at: customerData.created_at,
      updated_at: customerData.updated_at,
      use_case_count: customerData.use_case_count,
      departments: customerData.departments || [],
      total_impact: customerData.total_impact || 0,
    });
  };

  // direct single-use-case add (bypasses the assessment/template
  // flow on purpose: a use case is a first-class record with its own CRUD).
  const handleCreateUseCase = async () => {
    if (!selectedCustomer || !newUcTitle.trim() || ucBusy) return;
    setUcBusy(true);
    setUcError(null);
    setUcStatus(null);
    try {
      const deptObj = departmentObjects.find((d) => d.name === newUcDept);
      await api.create({
        title: newUcTitle.trim(),
        description: newUcDesc.trim() || undefined,
        department_id: deptObj?.id,
        department: newUcDept || undefined,
        status: newUcStatus,
        customer_id: selectedCustomer.id,
      });
      setShowNewUcForm(false);
      setNewUcTitle('');
      setNewUcDesc('');
      setNewUcDept('');
      setNewUcStatus('draft');
      await refreshCustomerData();
      setUcStatus('Use case created.');
    } catch (err) {
      setUcError(err instanceof Error ? err.message : 'Failed to create use case');
    } finally {
      setUcBusy(false);
    }
  };

  // delete with a consequence-stating confirm (the backend cascades
  // the use case's comments, score history, and AI predictions).
  const handleDeleteUseCase = async (useCase: UseCase) => {
    if (ucBusy) return;
    setUcBusy(true);
    setUcError(null);
    setUcStatus(null);
    try {
      await api.deleteUseCase(useCase.id);
      // If the deleted use case was open in the detail tab, fall back to
      // Overview (the detail view renders on selectedUseCase).
      if (selectedUseCase?.id === useCase.id) {
        setSelectedUseCase(null);
        setArea('overview');
      }
      await refreshCustomerData();
      setUcStatus('Use case deleted.');
    } catch (err) {
      setUcError(err instanceof Error ? err.message : 'Failed to delete use case');
    } finally {
      setUcBusy(false);
    }
  };

  const handleScore = async (useCaseId: number) => {
    if (!canAddUseCase || scoreLoading) return;
    setScoreLoading(true);
    // F4(c): 300s cap on the scoring fetch (client-side — the model
    // may keep running on the server; the abort message says so). The busy
    // surface is the shared detail's disabled buttons + "Scoring…" labels
    // (busy prop) — the guard above is the re-entry prevention.
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 300_000);
    try {
      await api.score(useCaseId, controller.signal);
      // Refresh use cases
      if (selectedCustomer) {
        const useCases = await api.getCustomerUseCases(selectedCustomer.name);
        setCustomerUseCases(useCases);
      }
      // Refresh selected use case data
      const refreshed = await api.get(useCaseId);
      if (refreshed) {
        setSelectedUseCase(refreshed);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Scoring failed');
    } finally {
      clearTimeout(timer);
      setScoreLoading(false);
    }
  };

  const getScoreColor = (score?: number) => {
    if (!score) return 'var(--neutral-400)';
    if (score >= 70) return 'var(--status-positive)';
    if (score >= 35) return 'var(--status-warning)';
    return 'var(--status-negative)';
  };

  // F12: retry the same load that failed (the mount-time refetch) — no
  // page reload; the view state (selection, tab, round input) survives.
  const retryLoad = () => {
    setError(null);
    if (selectedCustomerName) {
      loadCustomerAndDepartments(selectedCustomerName);
    } else if (selectedCustomer) {
      loadCustomerAndDepartments(selectedCustomer.name);
    } else {
      loadCustomers();
    }
  };

  // ── — two-level customer workspace navigation (UX-21) ──
  // Primary groups: Overview | Relationships | Pipeline | Intelligence |
  // Value | Team. Order, membership and labels come from the pure model in
  // lib/workspaceGroups.ts (labels follow docs/GLOSSARY.md); area ids are a
  // URL contract and never change. `edit` / `remove` (account management)
  // open from the header settings menu.
  const PRIMARY_AREAS = WORKSPACE_GROUPS.map(({ id, label }) => ({ id, label }));
  const SECONDARY_OF: Record<string, WorkspaceArea[]> = Object.fromEntries(
    WORKSPACE_GROUPS.filter(group => group.areas.length > 0).map(group => [group.id, group.areas]),
  );

  const primaryActive = groupOf(area);
  // The rail lookup is keyed by the PRIMARY area (area holds the secondary
  // id, e.g. 'intelligence-summary').
  const secondary = SECONDARY_OF[primaryActive] || [];
  // The use-case detail is a transient secondary of the Value group:
  // its rail item appears only while a use case is open.
  const secondaryItems: { id: string; label: string }[] = [
    ...secondary,
    ...(area === 'detail' && selectedUseCase
      ? [{ id: 'detail', label: selectedUseCase.title }]
      : []),
  ];

  const { state: nav, update: updateNav, reset: resetNav } = usePortfolioNavState(SIDE_LIST_NAV_DEFAULTS);
  const sideRows: SideListRow[] = useMemo(() => customers.map((c): SideListRow => ({
    id: c.id,
    name: c.name,
    description: c.description ?? null,
    vertical: c.vertical ?? null,
    branch: c.branch ?? null,
    salesArea: c.sales_area ?? null,
    primarySubsidiary: c.primary_subsidiary ?? null,
    primaryRep: c.primary_rep ?? null,
    managerName: c.manager_name ?? null,
    aliases: c.aliases ?? [],
    knownMetadata: true,
    source: c,
  })), [customers]);
  // Search/filter/sort span the FULL authorized list; the pager only slices.
  const shownSideRows = useMemo(() => sortRows(filterRows(sideRows, nav), nav), [sideRows, nav]);
  const pager = paginateNav(shownSideRows, nav, updateNav);

  // UX-35 responsive master-detail: drawer state, focus in on open, focus
  // back to the trigger on close, Escape closes.
  const narrowViewport = useNarrowViewport();
  const [customerDrawerOpen, setCustomerDrawerOpen] = useState(false);
  const drawerTriggerRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const drawerWasOpen = useRef(false);
  const drawerTitleId = useId();
  const showDrawer = narrowViewport && customerDrawerOpen;
  useEffect(() => {
    if (showDrawer) {
      drawerWasOpen.current = true;
      const first = drawerRef.current?.querySelector<HTMLElement>('input, select, [role="button"], button:not([aria-label="Close customer list"]), [tabindex]:not([tabindex="-1"])');
      (first ?? drawerRef.current)?.focus();
    } else if (drawerWasOpen.current) {
      drawerWasOpen.current = false;
      drawerTriggerRef.current?.focus();
    }
  }, [showDrawer]);
  // Picking a customer from the drawer closes it.
  useEffect(() => { setCustomerDrawerOpen(false); }, [selectedCustomer?.id]);
  // Widening past the breakpoint drops the drawer state.
  useEffect(() => { if (!narrowViewport) setCustomerDrawerOpen(false); }, [narrowViewport]);

  if (loading) return <div role="status" aria-live="polite" style={{ padding: '40px', textAlign: 'center', color: 'var(--neutral-500)' }} aria-label="Loading customer workspace"><Skeleton height={40} /><TableSkeleton columns={4} /></div>;

  // The master list content renders unchanged in the fixed 340px column
  // (desktop) or inside the drawer (<=900px).
  const customerListContent = (
    <>
          <div style={{ padding: '20px', borderBottom: '1px solid var(--divider)' }}>
            <h2 style={{ margin: '0 0 12px 0', fontSize: '1.2rem', color: 'var(--ink)' }}>My Customers</h2>
            {customers.length > 0 && (
              <>
                <PortfolioFilterBar rows={sideRows} state={nav} onChange={updateNav} onReset={resetNav} filteredCount={shownSideRows.length} sortKeys={SIDE_LIST_SORT_KEYS} defaults={SIDE_LIST_NAV_DEFAULTS} alwaysShowCount />
                <CustomerListPager {...pager.pagerProps} />
              </>
            )}
          </div>

          {/* New Customer Form */}
          {showNewCustomerForm && (
            <div style={{ padding: '16px', borderBottom: '1px solid var(--divider)', background: 'var(--neutral-0)' }}>
              <h4 style={{ margin: '0 0 12px 0', fontSize: 'var(--text-16)', color: 'var(--ink)', fontWeight: 600 }}>{creatingProspect ? 'New Prospect' : 'New Customer'}</h4>
              {creatingProspect && (
                <p data-testid="prospect-review-note" style={{ margin: '0 0 10px', fontSize: 'var(--text-12)', color: 'var(--neutral-600)' }}>
                  You will own this prospect provisionally. An administrator reviews new prospects and confirms or reassigns the owner.
                </p>
              )}
              <input aria-label="Enter customer name"
                type="text"
                placeholder="Customer name"
                value={newCustomerName}
                onChange={e => setNewCustomerName(e.target.value)}
                style={{ width: '100%', padding: '8px 10px', marginBottom: '8px', border: '1px solid var(--divider)', borderRadius: 'var(--radius)', fontSize: 'var(--text-14)', boxSizing: 'border-box' }}
                autoFocus
              />
              <input aria-label="Description (optional)"
                type="text"
                placeholder="Description (optional)"
                value={newCustomerDesc}
                onChange={e => setNewCustomerDesc(e.target.value)}
                style={{ width: '100%', padding: '8px 10px', marginBottom: '8px', border: '1px solid var(--divider)', borderRadius: 'var(--radius)', fontSize: 'var(--text-14)', boxSizing: 'border-box' }}
              />
              <select
                aria-label="New customer vertical"
                value={newCustomerVertical}
                onChange={e => setNewCustomerVertical(e.target.value)}
                style={{ width: '100%', padding: '8px 10px', marginBottom: '12px', border: '1px solid var(--divider)', borderRadius: 'var(--radius)', fontSize: 'var(--text-14)', boxSizing: 'border-box', background: 'var(--neutral-0)' }}
              >
                <option value="">Select vertical… (optional)</option>
                {verticals.map(v => <option key={v} value={v}>{v}</option>)}
              </select>
              {newCustomerVertical === 'Other' && (
                <p style={{ margin: '-4px 0 12px', color: 'var(--neutral-500)', fontSize: 'var(--text-12)' }}>
                  Describe the customer's industry in the description.
                </p>
              )}
              <div style={{ display: 'flex', gap: '8px' }}>
                <button aria-label="Create customer"
                  onClick={handleCreateCustomer}
                  disabled={creating || !newCustomerName.trim()}
                  style={{ flex: 1, padding: '8px', background: newCustomerName.trim() && !creating ? 'var(--brand-500)' : 'var(--neutral-400)', color: 'var(--neutral-0)', border: 'none', borderRadius: 'var(--radius)', cursor: newCustomerName.trim() && !creating ? 'pointer' : 'not-allowed', fontSize: '0.85rem', fontWeight: 600 }}
                >
                  {creating ? 'Creating...' : 'Create'}
                </button>
                <button aria-label="Cancel creating customer"
                  onClick={() => setShowNewCustomerForm(false)}
                  style={{ padding: '8px 12px', background: 'var(--neutral-100)', color: 'var(--neutral-500)', border: '1px solid var(--divider)', borderRadius: 'var(--radius)', cursor: 'pointer', fontSize: '0.85rem' }}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          <div style={{ padding: '12px', flex: 1, overflowY: 'auto' }}>
            {customers.length === 0 ? (
              <EmptyState compact title="No customers yet" explanation="Add a customer to begin your workspace." actionLabel="New customer" onAction={() => setShowNewCustomerForm(true)} />
            ) : shownSideRows.length === 0 ? (
              <div data-testid="no-matches" style={{ textAlign: 'center', padding: '20px 0' }}>
                <p style={{ margin: '0 0 8px', color: 'var(--neutral-500)', fontSize: '0.9rem' }}>{activeFilterSummary(nav)}</p>
                {isFiltered(nav, SIDE_LIST_NAV_DEFAULTS) && (
                  <button type="button" aria-label="Reset filters" onClick={resetNav} style={{ padding: '6px 12px', background: 'var(--neutral-100)', color: 'var(--neutral-700)', border: '1px solid var(--divider)', borderRadius: 'var(--radius)', cursor: 'pointer', fontSize: '0.85rem' }}>Reset filters</button>
                )}
              </div>
            ) : (
              pager.visible.map(row => row.source).map(customer => (
                <div
                  key={customer.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`Select customer ${customer.name}`}
                  onClick={() => selectCustomer(customer)}
                  onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); selectCustomer(customer); } }}
                  style={{
                    padding: '12px',
                    marginBottom: '8px',
                    background: selectedCustomer?.id === customer.id ? 'var(--brand-100)' : 'transparent',
                    border: selectedCustomer?.id === customer.id ? '1px solid var(--brand-500)' : '1px solid transparent',
                    borderRadius: 'var(--radius)',
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                  }}
                >
                  <div style={{ fontWeight: 600, color: 'var(--ink)', marginBottom: '4px' }}>{customer.name}</div>
                  {customer.description && (
                    <div style={{ fontSize: '0.8rem', color: 'var(--neutral-500)', marginBottom: '4px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {customer.description}
                    </div>
                  )}
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: 'var(--neutral-500)' }}>
                    <span>{customer.use_case_count} use cases</span>
                    <span>{customer.departments.length} departments</span>
                  </div>
                  {((customer as any).total_impact ?? 0) > 0 && (
                    <div style={{ fontSize: '0.75rem', color: 'var(--status-positive)', marginTop: '4px' }}>
                      Impact: ${((customer as any).total_impact ?? 0).toLocaleString()}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
    </>
  );

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: 'var(--neutral-0)' }}>
      {/* Left Panel - Customer List (only shown in multi-customer mode) */}
      {!selectedCustomerName && !narrowViewport && (
        <div style={{ width: '340px', background: 'var(--neutral-0)', borderRight: '1px solid var(--divider)', overflow: 'auto', display: 'flex', flexDirection: 'column' }}>
          {customerListContent}
        </div>
      )}
      {!selectedCustomerName && showDrawer && createPortal(
        <div style={{ position: 'fixed', inset: 0, zIndex: 'var(--z-drawer)' }}>
          <div data-testid="customer-drawer-scrim" aria-hidden="true" onClick={() => setCustomerDrawerOpen(false)} style={{ position: 'absolute', inset: 0, background: 'var(--overlay-scrim)' }} />
          <div ref={drawerRef} role="dialog" aria-modal="true" aria-labelledby={drawerTitleId} tabIndex={-1}
            onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation(); setCustomerDrawerOpen(false); } }}
            style={{ position: 'absolute', top: 0, left: 0, bottom: 0, width: '85vw', background: 'var(--neutral-0)', borderRight: '1px solid var(--divider)', overflow: 'auto', display: 'flex', flexDirection: 'column' }}>
            <span id={drawerTitleId} style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' }}>Customer list</span>
            <button type="button" aria-label="Close customer list" onClick={() => setCustomerDrawerOpen(false)} style={{ position: 'absolute', top: '12px', right: '12px', padding: '4px 10px', background: 'var(--neutral-100)', color: 'var(--neutral-700)', border: '1px solid var(--divider)', borderRadius: 'var(--radius)', cursor: 'pointer', fontSize: 'var(--text-14)' }}><X size={16} aria-hidden /></button>
          {customerListContent}
          </div>
        </div>,
        document.body,
      )}

      {/* Right Panel - Customer Detail (or single-customer full-width view) */}
      <div style={{ flex: 1, minWidth: 0, overflow: 'auto' }}>
        {!selectedCustomerName && narrowViewport && (
          <div style={{ padding: '12px 24px', borderBottom: '1px solid var(--divider)' }}>
            <button ref={drawerTriggerRef} data-testid="customer-drawer-trigger" type="button" aria-haspopup="dialog" aria-expanded={showDrawer} onClick={() => setCustomerDrawerOpen(true)}
              style={{ padding: '6px 12px', background: 'var(--neutral-100)', color: 'var(--ink)', border: '1px solid var(--divider)', borderRadius: 'var(--radius)', cursor: 'pointer', fontSize: 'var(--text-14)', fontWeight: 600 }}>
              Customers{selectedCustomer ? `: ${selectedCustomer.name}` : ''}
            </button>
          </div>
        )}
        {/* F12: a transient load failure is an inline banner with a Retry
            that re-runs the same load — the view (selection, tab, round
            input) is no longer unmounted for a full page reload. */}
        {error && (
          <div role="alert" aria-live="assertive" style={{ padding: '12px 24px', background: 'var(--status-negative-soft)', borderLeft: '4px solid var(--status-negative)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
            <span style={{ color: 'var(--status-negative)', fontSize: '0.9rem', fontWeight: 500 }}><span aria-hidden="true"><AlertTriangle size="1em" aria-hidden style={{ verticalAlign: 'text-bottom' }} /> </span>{error}</span>
            <button aria-label="Retry loading customer dashboard"
              onClick={retryLoad}
              style={{ padding: '6px 12px', border: '1px solid var(--status-negative)', borderRadius: 'var(--radius-sm)', background: 'var(--neutral-0)', color: 'var(--status-negative)', cursor: 'pointer', fontWeight: 600, whiteSpace: 'nowrap' }}
            >
              Retry
            </button>
          </div>
        )}
        {!selectedCustomer ? (
          unavailableCustomerId ? (
            // UX-55: the requested deep link resolved to no loaded row —
            // say so explicitly instead of the silent generic fallback.
            <div role="alert" style={{ padding: '40px', textAlign: 'center' }}>
              <h1 style={{ margin: '0 0 12px 0', fontSize: 'var(--text-24)', fontWeight: 700, color: 'var(--neutral-700)' }}>Customers</h1>
              <h2 style={{ margin: '0 0 12px 0', color: 'var(--status-negative)' }}>Customer Not Available</h2>
              <p style={{ color: 'var(--neutral-500)' }}>
                This customer is not in your list — it may no longer exist, or you may not have access to it.
              </p>
              {onDismissUnavailable && (
                <button type="button" onClick={onDismissUnavailable}
                  aria-label="Back to customer list"
                  style={{ marginTop: '8px', padding: '8px 16px', background: 'var(--brand-500)', color: 'var(--neutral-0)', border: 'none', borderRadius: 'var(--radius)', cursor: 'pointer', fontWeight: 600 }}>
                  Back to customer list
                </button>
              )}
            </div>
          ) : (
            <div style={{ padding: '40px', textAlign: 'center', color: 'var(--neutral-500)' }}>
              <h1 style={{ margin: '0 0 12px 0', fontSize: 'var(--text-24)', fontWeight: 700, color: 'var(--neutral-700)' }}>Customers</h1>
              <h2 style={{ margin: '0 0 12px 0', color: 'var(--neutral-700)' }}>Select a Customer</h2>
              <p>Choose a customer from the left panel to view their assessments and analytics.</p>
            </div>
          )
        ) : userLoading || accessCustomer !== selectedCustomer.name ? (
          <div style={{ padding: '40px', textAlign: 'center' }} role="status" aria-label="Checking access"><Skeleton height={80} /></div>
        ) : userAccessError ? (
          <div role="alert" style={{ padding: '40px', textAlign: 'center', color: 'var(--status-negative)' }}>
            <h2 style={{ margin: '0 0 12px 0', color: 'var(--status-negative)' }}>Access Check Failed</h2>
            <p>The access check could not be completed. Retry here, or contact your administrator if it continues.</p>
            <button type="button" onClick={() => onNavigate('customers')}>Back to customers</button>
            <button onClick={() => setAccessRetry(count => count + 1)}>Retry</button>
          </div>
        ) : !userAccess ? (
          <div style={{ padding: '40px', textAlign: 'center', color: 'var(--status-negative)' }}>
            <h2 style={{ margin: '0 0 12px 0', color: 'var(--status-negative)' }}>No Access</h2>
            <p>You do not have access to view this customer's data.</p>
            <p>Contact the customer owner or your administrator to arrange access.</p>
            <button type="button" onClick={() => onNavigate('customers')}>Back to customers</button>
          </div>
        ) : (
          <div className="crm-workspace" style={{ padding: '24px', minWidth: 0 }}>
            {/* Breadcrumbs: replace the
                "Back to Dashboard" + "My Customers" button pair with a
                standard Dashboard / Customers / {customer} path. */}
            <Breadcrumbs
              onHome={() => onNavigate('dashboard')}
              crumbs={[
                { label: 'Customers', onCrumbClick: () => onNavigate('customers') },
                { label: selectedCustomer.name },
              ]}
            />

            {/* Compact persistent customer header: name/description/ownership/departments/
                metadata in one unified surface; the full-width active-
                assessment banner is now a compact status element inside
                the header; Edit/Remove live in the overflow settings
                menu, and a single "+ Add" control exposes create actions. */}
            <CustomerHeader
              name={selectedCustomer.name}
              description={selectedCustomer.description || undefined}
              vertical={selectedCustomer.vertical}
              branch={selectedCustomer.branch}
              primaryRep={selectedCustomer.primary_rep}
              managerName={selectedCustomer.manager_name}
              insideSales={(selectedCustomer.inside_sales ?? []).map((rep) => rep.name)}
              salesOps={(selectedCustomer.sales_ops ?? []).map((rep) => rep.name)}
              userRole={userRole}
              canManageCustomer={canManageCustomer}
              canManageAliases={canManageAliases}
              canAddUseCase={canAddUseCase}
              createPermissions={workspaceActions?.capabilities}
              activeRound={primaryActive === 'assessments' && activeRound ? {
                generic: activeRound.assessment_type === 'generic',
                completed: customerUseCases.filter(u => u.assessment_id === activeRound.id && u.status === 'completed').length,
                name: activeRound.name,
                total: activeRound.use_case_count ?? 0,
                scored: customerUseCases.filter(
                  (u) => u.assessment_id == activeRound.id && u.overall_score != null
                ).length,
              } : null}
              onManageRounds={() => setArea('assessments')}
              onAdd={(target) => {
                const destinations: Record<string, string> = { contact: 'contacts', activity: 'activities', task: 'tasks', deal: 'sales-deals' };
                if (destinations[target] && workspaceActions?.capabilities[target]) {
                  setQuickCreate(previous => ({ customer: selectedCustomer.id, target, request: (previous?.request ?? 0) + 1 }));
                  setArea(destinations[target]);
                } else if (target === 'use-case') {
                  setUcError(null);
                  setUcStatus(null);
                  setShowNewUcForm(true);
                } else if (target === 'technology') {
                  setArea('technology-inventory');
                } else if (target === 'sales-note') {
                  setArea('sales-notes');
                } else if (target === 'knowledge') {
                  setArea('customer-knowledge');
                } else if (target === 'assessment') {
                  startNewAssessment();
                }
              }}
              onOpenSettings={(target) => {
                // all account-management
                // destinations (Edit Customer / Departments / Remove) are
                // transient surfaces opened from this menu — never primary
                // navigation areas. 'team' stays a real area (rail default).
                if (target === 'edit' || target === 'remove') {
                  // The menu item unmounts; restore focus to its persistent opener.
                  document.querySelector<HTMLButtonElement>('button[aria-label="Customer settings"]')?.focus();
                  setSettingsDialog(target);
                } else {
                  setArea(target);
                }
              }}
            />

            {actionsError && <p role="status">Create actions unavailable. <button type="button" onClick={retryActions}>Retry actions</button></p>}

            {/* in-account cross-module search (the account workspace's
                one search box; results deep-link to the owning rail area). */}
            <Suspense fallback={<div role="status" aria-label="Loading account search"><Skeleton height={40} /></div>}>
            <AccountSearchPanel key={selectedCustomer.id}
              customerId={selectedCustomer.id}
              onSelect={(module, id) => {
                customerRecord.select(module, id);
              }}
            />
            </Suspense>

            {/* Admin-only per-customer sales-team correction surface. */}
            {getAuthIsAdmin() && (
              <details className="crm-disclosure"><summary>Sales team administration</summary>
              <CustomerSalesTeam
                customerName={selectedCustomer.name}
                onSaved={refreshCustomerData}
              /></details>
            )}

            {/* Two-level customer workspace navigation: the ~5 primary areas plus the
                per-area secondary rail. The use-case detail is a
                transient secondary of the Value group (it is only
                reached from the Use Cases table). */}
            <WorkspaceNavOverflow><SegmentedNav
              panelId={workspacePanelId}
              variant="primary"
              ariaLabel="Customer areas"
              items={PRIMARY_AREAS.map((a) => ({ id: a.id, label: a.label }))}
              activeId={primaryActive}
              onChange={(id) => setArea(SECONDARY_OF[id]?.[0]?.id || id)}
            />
            {secondaryItems.length > 0 && (
              <SegmentedNav
                panelId={workspacePanelId}
                variant="secondary"
                ariaLabel={`${primaryActive} sections`}
                items={secondaryItems}
                activeId={area}
                onChange={(id) => setArea(id)}
              />
            )}

            </WorkspaceNavOverflow>
            <section id={workspacePanelId} role="tabpanel" aria-label={`${PRIMARY_AREAS.find(item => item.id === primaryActive)?.label || primaryActive} content`} tabIndex={0}>
            <Suspense fallback={<div role="status" aria-label="Loading account" style={{ display: 'grid', gap: 'var(--space-3)', padding: 'var(--space-5) 0' }}><Skeleton height={32} width="40%" /><Skeleton height={240} /></div>}>
            {customerRecord.record && <SelectedCustomerRecord onChanged={() => setRecordRefresh(value => value + 1)} customerName={selectedCustomer.name} onOpenRecord={customerRecord.select} key={`${customerRecord.record.customerId}-${customerRecord.record.module}-${customerRecord.record.id}-${recordRefresh}`} onEditDeal={id => setQuickCreate(previous => ({ customer: selectedCustomer.id, target: 'deal-edit', request: (previous?.request ?? 0) + 1, id }))} selection={customerRecord.record} onClose={customerRecord.clear} />}

            {/* Area content */}
            {area === 'overview' && (
              <div>
                {/* executive account view: balanced headline
                    metrics, the Account Snapshot, the four actionable
                    intelligence summaries, and the small Priority Use
                    Cases list. Deterministic
                    fed by the account-workspace endpoint; provenance via
                    tooltip, not a "Derived" label. The dense
                    use-case working table stays one rail step away. */}
                <AccountOverview
                  customerId={selectedCustomer.id}
                  userRole={userRole}
                  onNavigate={(target) => {
                    if (target.startsWith('deal:')) customerRecord.select('deal', Number(target.slice(5)));
                    else if (target === 'tasks-overdue') setArea('tasks', { customerId: selectedCustomer.id, prefix: 'task', params: { view: 'overdue' } });
                    else if (target === 'renewals-due') setArea('sales-pipeline', { customerId: selectedCustomer.id, prefix: 'renewal', params: { bucket: 'due' } });
                    else if (target === 'buying-gaps') setArea('contacts', { customerId: selectedCustomer.id, prefix: 'contact', params: { coverage: 'gaps' } });
                    else setArea(target);
                  }}
                />

              </div>
            )}

            {area === 'intelligence-summary' && (
              <div>
                {/* Intelligence ▸ Summary: the actionable
                    customer-intelligence summaries on their own. F4: the
                    Customer Intelligence Constellation (deterministic
                    graph projection of this customer's technologies, use
                    cases, notes, assessments + opportunities, with
                    dependency relationships) is the principal analytical
                    visualization of this section — it is NOT copied into
                    the Overview (which keeps only a lightweight teaser).
                    The dense use-case working view is one rail step over.
                    Departments (account management) is under the Team area. */}
                <CustomerIntelligenceConstellation
                  customerId={selectedCustomer.id}
                  customerName={selectedCustomer.name || ''}
                  onNavigate={(target) => {
                    if (target.startsWith('deal:')) customerRecord.select('deal', Number(target.slice(5)));
                    else if (target === 'tasks-overdue') setArea('tasks', { customerId: selectedCustomer.id, prefix: 'task', params: { view: 'overdue' } });
                    else if (target === 'renewals-due') setArea('sales-pipeline', { customerId: selectedCustomer.id, prefix: 'renewal', params: { bucket: 'due' } });
                    else if (target === 'buying-gaps') setArea('contacts', { customerId: selectedCustomer.id, prefix: 'contact', params: { coverage: 'gaps' } });
                    else setArea(target);
                  }}
                />
                <IntelligencePanels customerId={selectedCustomer.id} />
              </div>
            )}

            {area === 'use-cases' && (
              <div>
                {/* Use Cases working view (moved here from Overview —
                    the dense operational table lives in the working view
                    the user intentionally navigates to).
                    The Overview includes a small Priority Use Cases section. */}
                <div style={{ background: 'var(--neutral-0)', borderRadius: 'var(--radius)', boxShadow: 'var(--shadow-card)', overflow: 'hidden' }}>
                  <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--divider)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                    <h3 style={{ margin: 0, fontSize: '1rem', color: 'var(--neutral-700)' }}>
                      Use Cases ({ucRoundFilter == null ? customerUseCases.length : `${visibleUseCases.length} of ${customerUseCases.length}`})
                    </h3>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                      {/* UX-58: round filter — shown once a customer has
                          more than one round; the round rows' "Review
                          round" action sets it. */}
                      {assessments.length > 1 && (
                        <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: 'var(--text-14)', color: 'var(--neutral-500)' }}>
                          Round
                          <select
                            aria-label="Filter use cases by round"
                            value={ucRoundFilter == null ? 'all' : String(ucRoundFilter)}
                            onChange={(e) => setUcRoundFilter(e.target.value === 'all' ? null : Number(e.target.value))}
                            style={{ padding: '6px 10px', borderRadius: 'var(--radius)', border: '1px solid var(--divider)', background: 'var(--neutral-0)', color: 'var(--neutral-700)', fontSize: 'var(--text-14)' }}
                          >
                            <option value="all">All rounds</option>
                            {assessments.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                          </select>
                        </label>
                      )}
                      {ucStatus && <span role="status" aria-live="polite" style={{ fontSize: '0.85rem', color: 'var(--status-positive)' }}>{ucStatus}</span>}
                      {ucError && <span role="alert" aria-live="assertive" style={{ fontSize: '0.85rem', color: 'var(--status-negative)' }}>{ucError}</span>}
                      {/* UX audit #9: the disabled reason was only in `title`
                          (not announced to screen readers) — mirror it into
                          aria-label so SR users learn WHY the control is off. */}
                      <button
                        aria-label={!canAddUseCase ? 'Add use case — read-only access: adding use cases requires account edit permission' : 'Add use case'}
                        disabled={!canAddUseCase || ucBusy}
                        title={!canAddUseCase ? 'Read-only access: adding use cases requires account edit permission' : undefined}
                        onClick={() => { setUcError(null); setUcStatus(null); setShowNewUcForm((v) => !v); }}
                        style={{ padding: '6px 14px', background: canAddUseCase ? 'var(--brand-500)' : 'var(--neutral-100)', color: canAddUseCase ? 'var(--neutral-0)' : 'var(--neutral-500)', border: canAddUseCase ? 'none' : '1px solid var(--divider)', borderRadius: 'var(--radius)', cursor: canAddUseCase && !ucBusy ? 'pointer' : 'not-allowed', fontSize: '0.85rem', fontWeight: 600 }}
                      >
                        + Add Use Case
                      </button>
                    </div>
                  </div>
                  {showNewUcForm && canAddUseCase && (
                    <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--divider)', background: 'var(--neutral-50)' }}>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px', marginBottom: '10px' }}>
                        <input aria-label="New use case title"
                          type="text" placeholder="Use case title"
                          value={newUcTitle}
                          onChange={(e) => setNewUcTitle(e.target.value)}
                          style={{ padding: '8px 10px', border: '1px solid var(--divider)', borderRadius: 'var(--radius)', fontSize: '0.9rem', boxSizing: 'border-box' }}
                          autoFocus
                        />
                        <input aria-label="New use case description"
                          type="text" placeholder="Description (optional)"
                          value={newUcDesc}
                          onChange={(e) => setNewUcDesc(e.target.value)}
                          style={{ padding: '8px 10px', border: '1px solid var(--divider)', borderRadius: 'var(--radius)', fontSize: '0.9rem', boxSizing: 'border-box' }}
                        />
                        <select aria-label="New use case department"
                          value={newUcDept}
                          onChange={(e) => setNewUcDept(e.target.value)}
                          style={{ padding: '8px 10px', border: '1px solid var(--divider)', borderRadius: 'var(--radius)', fontSize: '0.9rem', background: 'var(--neutral-0)' }}
                        >
                          <option value="">— No department —</option>
                          {departmentObjects.map((d) => <option key={d.id} value={d.name}>{d.name}</option>)}
                        </select>
                        <select aria-label="New use case status"
                          value={newUcStatus}
                          onChange={(e) => setNewUcStatus(e.target.value)}
                          style={{ padding: '8px 10px', border: '1px solid var(--divider)', borderRadius: 'var(--radius)', fontSize: '0.9rem', background: 'var(--neutral-0)' }}
                        >
                          <option value="draft">Draft</option>
                          <option value="active">Active</option>
                          <option value="completed">Completed</option>
                        </select>
                      </div>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button aria-label="Create use case"
                          disabled={ucBusy || !newUcTitle.trim()}
                          onClick={handleCreateUseCase}
                          style={{ padding: '8px 16px', background: ucBusy || !newUcTitle.trim() ? 'var(--neutral-400)' : 'var(--brand-500)', color: 'var(--neutral-0)', border: 'none', borderRadius: 'var(--radius)', cursor: ucBusy || !newUcTitle.trim() ? 'not-allowed' : 'pointer', fontSize: '0.85rem', fontWeight: 600 }}
                        >
                          {ucBusy ? 'Saving…' : 'Create use case'}
                        </button>
                        <button aria-label="Cancel add use case"
                          onClick={() => { setShowNewUcForm(false); setNewUcTitle(''); setNewUcDesc(''); setNewUcDept(''); setNewUcStatus('draft'); }}
                          style={{ padding: '8px 16px', background: 'var(--neutral-0)', color: 'var(--neutral-500)', border: '1px solid var(--neutral-400)', borderRadius: 'var(--radius)', cursor: 'pointer', fontSize: '0.85rem' }}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                  {visibleUseCases.length === 0 ? (
                    customerUseCases.length === 0 ? (
                      <EmptyState title="No use cases for this customer yet." explanation="Create the first use case to begin discovery." actionLabel={canAddUseCase ? 'Add Use Case' : undefined} onAction={canAddUseCase ? () => setShowNewUcForm(true) : undefined} />
                    ) : (
                      // UX-58: the filter is on and this round holds none.
                      <EmptyState
                        title={`No use cases in ${assessments.find((a) => a.id === ucRoundFilter)?.name ?? 'this round'}`}
                        explanation="Pick another round above, or switch to All rounds."
                        actionLabel="Show all rounds"
                        onAction={() => setUcRoundFilter(null)}
                      />
                    )
                  ) : (
                    <div style={{ overflowX: 'auto' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                        <thead>
                          <tr style={{ borderBottom: '2px solid var(--divider)' }}>
                            {[...['Title', 'Department', 'Status', 'Score', 'Savings', 'Revenue', 'Created'], ...(canDeleteUseCase ? ['Actions'] : [])].map(h => (
                              <th key={h} style={{ padding: '12px 16px', textAlign: 'left', fontSize: '0.85rem', fontWeight: 600, color: 'var(--neutral-500)' }}>{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {visibleUseCases.map(uc => (
                            <tr key={uc.id} role="button" tabIndex={0} aria-label={`Open assessment ${uc.title}`} style={{ borderBottom: '1px solid var(--neutral-100)', cursor: 'pointer' }} onClick={() => selectUseCase(uc)} onKeyDown={(event) => { if (event.target instanceof HTMLButtonElement) return; if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); selectUseCase(uc); } }}>
                              <td style={{ padding: '12px 16px', fontWeight: 500, color: 'var(--ink)' }}>{uc.title}</td>
                              <td style={{ padding: '12px 16px', color: 'var(--neutral-500)' }}>{uc.department || '-'}</td>
                              <td style={{ padding: '12px 16px' }}>
                                <span style={{
                                  padding: '4px 10px',
                                  borderRadius: 'var(--radius)',
                                  background: uc.status === 'active' ? 'var(--status-positive-soft)' : uc.status === 'completed' ? 'var(--status-info-soft)' : 'var(--status-warning-soft)',
                                  color: uc.status === 'active' ? 'var(--status-positive-on-soft)' : uc.status === 'completed' ? 'var(--status-info-on-soft)' : 'var(--status-warning-on-soft)',
                                  fontSize: '0.8rem',
                                  fontWeight: 600,
                                  textTransform: 'capitalize',
                                }}>{uc.status}</span>
                              </td>
                              <td style={{ padding: '12px 16px', fontWeight: 'bold', color: getScoreColor(uc.overall_score) }}>
                                {uc.overall_score != null ? uc.overall_score.toFixed(1) : '—'}
                              </td>
                              <td style={{ padding: '12px 16px', color: 'var(--status-positive)' }}>
                                {uc.estimated_savings ? `$${uc.estimated_savings.toLocaleString()}` : '—'}
                              </td>
                              <td style={{ padding: '12px 16px', color: 'var(--brand-700)' }}>
                                {uc.estimated_revenue ? `$${uc.estimated_revenue.toLocaleString()}` : '—'}
                              </td>
                              <td style={{ padding: '12px 16px', color: 'var(--neutral-500)', fontSize: '0.85rem' }}>
                                {new Date(uc.created_at).toLocaleDateString()}
                              </td>
                              {canDeleteUseCase && (
                                <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                                  {/* per-row
                                      overflow menu instead of a repetitive
                                      Delete button — the destructive action
                                      keeps its confirmation flow. */}
                                  <RowActions
                                    ariaLabel={`Actions for use case ${uc.title}`}
                                    items={[{
                                      label: `Delete use case ${uc.title}`,
                                      onClick: () => { if (!ucBusy) setDeleteUseCase(uc); },
                                      destructive: true,
                                      disabled: ucBusy,
                                    }]}
                                  />
                                </td>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Account-management surface
                opened from the header settings menu (or the MyDashboard
                edit/remove deep links) as a transient overlay on top of the
                current area — no more edit/remove nav areas, no more
                confirmation-less direct remove. */}
            <Dialog open={settingsDialog === 'edit' && (canManageCustomer || canManageAliases)} label="Edit customer" onClose={() => { setSettingsDialog(null); setMutationStatus(null); }}>
                    <div style={{ marginBottom: '18px' }}><div style={{ fontWeight: 600, color: 'var(--neutral-700)' }}>Name</div><div style={{ padding: '10px 0', color: 'var(--neutral-500)' }}>{selectedCustomer.name}</div><div style={{ fontSize: '0.82rem', color: 'var(--neutral-500)' }}>The name is fixed because use cases and projections reference it.</div></div>
                    {/* Description + vertical are customer metadata (owner/admin);
                        a sales admin opens this dialog for the Aliases only. */}
                    {canManageCustomer && (
                      <>
                        <Field label="Description" error={mutationError || undefined}>
                        <textarea value={editDescription} onChange={(e) => setEditDescription(e.target.value)} rows={6} style={{ width: '100%', boxSizing: 'border-box', padding: '12px', border: '1px solid var(--neutral-400)', borderRadius: 'var(--radius)', font: 'inherit', resize: 'vertical' }} /></Field>
                        <Field label="Vertical" help="Choose the customer's industry, or leave it unset.">
                        <select value={editVertical} onChange={(e) => setEditVertical(e.target.value)} style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', border: '1px solid var(--neutral-400)', borderRadius: 'var(--radius)', font: 'inherit', background: 'var(--neutral-0)' }}>
                          <option value="">— None —</option>
                          {verticals.map(v => <option key={v} value={v}>{v}</option>)}
                        </select></Field>
                      </>
                    )}
                    {/* aliases are edited here,
                        under Edit Customer — not as an Overview card. */}
                    <CustomerAliasesField
                      customerName={selectedCustomer.name}
                      canManage={canManageAliases}
                      onChange={(names) => {
                        // Keep the list payload's aliases (My Customers
                        // alias-aware search) current without a reload.
                        setCustomers((prev) => prev.map((c) => (c.id === selectedCustomer.id ? { ...c, aliases: names } : c)));
                        setSelectedCustomer({ ...selectedCustomer, aliases: names });
                      }}
                    />
                    {mutationStatus && <div role="status" style={{ color: 'var(--status-positive)', marginTop: '12px' }}>{mutationStatus}</div>}
                    <div style={{ display: 'flex', gap: '10px', marginTop: '18px' }}>{canManageCustomer && <button aria-label="Save customer settings" disabled={mutationBusy} onClick={saveCustomer} style={{ padding: '10px 20px', background: 'var(--brand-500)', color: 'var(--neutral-0)', border: 'none', borderRadius: 'var(--radius)', cursor: mutationBusy ? 'not-allowed' : 'pointer' }}>{mutationBusy ? 'Saving…' : 'Save'}</button>}<button aria-label="Cancel customer settings" onClick={() => { setSettingsDialog(null); setMutationStatus(null); }} style={{ padding: '10px 20px', background: 'var(--neutral-0)', color: 'var(--neutral-500)', border: '1px solid var(--neutral-400)', borderRadius: 'var(--radius)', cursor: 'pointer' }}>{canManageCustomer ? 'Cancel' : 'Close'}</button></div>
            </Dialog>
            <ConfirmDialog open={settingsDialog === 'remove' && canManageCustomer} title="Remove customer" confirmLabel="Confirm remove" confirmVariant="danger" busy={mutationBusy}
              onCancel={() => { setSettingsDialog(null); setMutationError(null); }} onConfirm={() => { void removeCustomer(); }}
              consequence={<><span>Removing {selectedCustomer.name} permanently deletes {customerUseCases.length} use cases, {departmentObjects.length} departments, {assessments.length} assessment rounds, all projections, rep-owned deals, stage history, evidence links, team assignments and notifications. This cannot be undone.</span>{mutationError && <p role="alert">{mutationError}</p>}</>} />
            <ConfirmDialog open={deleteUseCase !== null} title="Delete use case?" confirmLabel="Delete use case" confirmVariant="danger"
              consequence={`Permanently delete use case "${deleteUseCase?.title ?? ''}"? Its comments, scores, and predictions are removed too. This cannot be undone.`}
              onCancel={() => setDeleteUseCase(null)} onConfirm={() => { const target = deleteUseCase; setDeleteUseCase(null); if (target) void handleDeleteUseCase(target); }} />

            {area === 'assessments' && (
              <div>
                <section aria-label="Customer discovery overview" style={{ marginBottom: '24px' }}>
                  <h2 style={{ margin: '0 0 8px', color: 'var(--ink)' }}>Customer discovery &amp; value</h2>
                  <p style={{ margin: '0 0 16px', color: 'var(--neutral-500)' }}>
                    Capture customer needs, evaluate use cases, and connect findings to the account plan. Assessment rounds preserve each discovery cycle.
                  </p>
                  <dl style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '12px', margin: '0 0 16px' }}>
                    {[
                      ['Active rounds', roundsLoading ? null : roundsLoadError ? 'Unavailable' : assessments.filter((round) => round.status === 'active').length],
                      ['Customer use cases', loading ? null : error ? 'Unavailable' : customerUseCases.length],
                      ['AI use cases scored', loading || roundsLoading ? null : error || roundsLoadError ? 'Unavailable' : customerUseCases.filter((useCase) => !genericRoundIds.has(useCase.assessment_id ?? -1) && useCase.overall_score != null).length],
                      ['Draft use cases', loading ? null : error ? 'Unavailable' : customerUseCases.filter((useCase) => useCase.status === 'draft').length],
                    ].map(([label, value]) => (
                      <div key={label} style={{ padding: '16px', border: '1px solid var(--divider)', borderRadius: 'var(--radius)' }}>
                        <dt style={{ color: 'var(--neutral-500)', fontSize: '0.85rem' }}>{label}</dt>
                        <dd style={{ margin: '6px 0 0', color: 'var(--ink)', fontSize: '1.6rem', fontWeight: 600 }}>{value == null ? <Skeleton height={32} /> : value}</dd>
                      </div>
                    ))}
                  </dl>
                  {activeRound && <section className="crm-surface" aria-label="Active discovery cycle" style={{ marginBottom: 16 }}>
                    <h3 style={{ marginTop: 0 }}>{activeRound.name}</h3>
                    {activeRound.purpose && <p>{activeRound.purpose}</p>}
                    <p>{activeRound.assessment_type === 'generic' ? 'Discovery cycle · track use-case completion' : 'AI readiness cycle · score eligible use cases'}</p>
                    <p>{customerUseCases.filter(u => u.assessment_id === activeRound.id && u.status === 'completed').length} use cases completed · {customerUseCases.filter(u => u.assessment_id === activeRound.id && u.status === 'draft').length} drafts</p>
                    <button type="button" onClick={() => openUseCases(activeRound.id)}>Continue reviewing use cases</button>
                  </section>}
                  <nav aria-label="Discovery next steps" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    {[
                      ['use-cases', 'Review customer use cases'],
                      ['business-impact', 'Explore business impact'],
                      ['account-strategy', 'Open account plan'],
                    ].map(([destination, label]) => (
                      <button key={destination} type="button"
                        onClick={() => { if (destination === 'use-cases') openUseCases(null); else setArea(destination as string); }}
                        style={{ padding: '8px 12px', border: '1px solid var(--divider)', borderRadius: 'var(--radius)', background: 'var(--brand-50)', color: 'var(--brand-700)', cursor: 'pointer' }}>
                        {label} →
                      </button>
                    ))}
                  </nav>
                </section>
                {/* one consolidated card for the
                    Rounds area — the round registry, the round workflow
                    (create/archive), and starting a new assessment. The
                    duplicated "Assessment Report" use-case table is gone
                    (the dense working table lives one rail step over under
                    Use Cases) and the customer name is not
                    repeated inside the workspace. */}
                <div style={{ background: 'var(--neutral-0)', borderRadius: 'var(--radius)', padding: '20px', boxShadow: 'var(--shadow-card)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
                    <h2 style={{ margin: 0, fontSize: '1.2rem', color: 'var(--ink)' }}>Assessment Rounds</h2>
                  </div>
                  {canAddUseCase && <details className="crm-disclosure">
                    <summary>New assessment round</summary>
                    <div className="crm-actions">
                      <input aria-label="New round name" type="text" placeholder="Round name (e.g. Q4 2026)"
                        value={newRoundName}
                        onChange={(e) => setNewRoundName(e.target.value)}
                        style={{ padding: '8px 12px', border: '1px solid var(--divider)', borderRadius: 'var(--radius)', fontSize: '0.9rem' }} />
                      <button aria-label="Create assessment round"
                        disabled={roundsBusy || !newRoundName.trim() || !newRoundType}
                        onClick={handleCreateRound}
                        style={{ padding: '8px 16px', background: roundsBusy || !newRoundName.trim() || !newRoundType ? 'var(--neutral-400)' : 'var(--brand-500)', color: 'var(--neutral-0)', border: 'none', borderRadius: 'var(--radius)', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 600 }}>
                        + New Round
                      </button>
                    </div>
                  {/*explicit round type — neither option is
                      preselected, and + New Round stays disabled until one is
                      chosen. Purpose is optional for both types. */}
                  <fieldset style={{ border: '1px solid var(--divider)', borderRadius: 'var(--radius)', padding: '10px 14px', margin: '0 0 16px 0' }}>
                    <legend style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--neutral-700)', padding: '0 4px' }}>Round type</legend>
                    <div role="radiogroup" aria-label="Round type" style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <label style={{ display: 'flex', gap: '8px', alignItems: 'center', fontSize: '0.9rem', color: 'var(--ink)', cursor: 'pointer' }}>
                        <input type="radio" name="new-round-type" value="ai"
                          checked={newRoundType === 'ai'}
                          onChange={() => setNewRoundType('ai')} />
                        AI readiness assessment (dimension scoring, forecasts, readiness insight)
                      </label>
                      <label style={{ display: 'flex', gap: '8px', alignItems: 'center', fontSize: '0.9rem', color: 'var(--ink)', cursor: 'pointer' }}>
                        <input type="radio" name="new-round-type" value="generic"
                          checked={newRoundType === 'generic'}
                          onChange={() => setNewRoundType('generic')} />
                        Generic discovery assessment (no AI scoring)
                      </label>
                    </div>
                    {newRoundType && (
                      <textarea aria-label="Round purpose (optional)"
                        placeholder="Purpose (optional) — why this round is being run"
                        value={newRoundPurpose}
                        onChange={(e) => setNewRoundPurpose(e.target.value)}
                        rows={2}
                        style={{ marginTop: '10px', width: '100%', boxSizing: 'border-box', padding: '8px 12px', border: '1px solid var(--divider)', borderRadius: 'var(--radius)', fontSize: '0.9rem', font: 'inherit' }} />
                    )}
                  </fieldset>
                  </details>}
                  {roundError && (
                    <div role="alert" aria-live="assertive" style={{ padding: '10px 14px', background: 'var(--status-negative-soft)', borderLeft: '4px solid var(--status-negative)', borderRadius: 'var(--radius-sm)', color: 'var(--status-negative)', fontSize: '0.85rem', marginBottom: '12px' }}>
                      <span aria-hidden="true"><AlertTriangle size="1em" aria-hidden style={{ verticalAlign: 'text-bottom' }} /> </span>{roundError}
                    </div>
                  )}
                  {roundsLoading ? <div role="status" aria-label="Loading assessment rounds"><TableSkeleton columns={5} /></div> : roundsLoadError ? (
                    <div role="alert">Assessment rounds unavailable. <button type="button" onClick={() => void loadAssessments()}>Retry rounds</button></div>
                  ) : assessments.length === 0 ? (
                    <EmptyState title="No assessment rounds yet." explanation="Create a discovery or AI readiness round to organize this customer's needs and use cases." actionLabel={canAddUseCase ? 'New assessment round' : undefined} onAction={canAddUseCase ? () => { const input = document.querySelector<HTMLInputElement>('input[aria-label="New round name"]'); const disclosure = input?.closest('details'); if (disclosure) disclosure.open = true; input?.focus(); } : undefined} />
                  ) : (
                    <div role="region" aria-label="Assessment rounds" tabIndex={0} style={{ overflowX: 'auto' }}><table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem' }}>
                      <thead>
                        <tr style={{ borderBottom: '1px solid var(--divider)', color: 'var(--neutral-500)', textAlign: 'left' }}>
                          <th style={{ padding: '8px' }}>Round</th>
                          <th style={{ padding: '8px' }}>Status</th>
                          <th style={{ padding: '8px' }}>Use cases</th>
                          <th style={{ padding: '8px' }}>Created</th>
                          <th style={{ padding: '8px' }} aria-label="Round actions"></th>
                        </tr>
                      </thead>
                      <tbody>
                        {assessments.map((a) => (
                          <tr key={a.id} style={{ borderBottom: '1px solid var(--divider)' }}>
                            <td style={{ padding: '8px', fontWeight: 600, color: 'var(--ink)' }}>
                              {a.name}
                              <span data-testid={`round-type-${a.id}`} style={{ marginLeft: '8px', padding: '1px 8px', borderRadius: 'var(--radius)', fontSize: '0.7rem', fontWeight: 600, background: a.assessment_type === 'generic' ? 'var(--neutral-100)' : 'var(--brand-100)', color: a.assessment_type === 'generic' ? 'var(--neutral-700)' : 'var(--brand-700)' }}>
                                {a.assessment_type === 'generic' ? 'Generic' : 'AI'}
                              </span>
                              {a.purpose?.trim() && (
                                <div data-testid={`round-purpose-${a.id}`} style={{ fontWeight: 400, fontSize: '0.8rem', color: 'var(--neutral-500)', marginTop: '2px' }}>{a.purpose}</div>
                              )}
                            </td>
                            <td style={{ padding: '8px' }}>
                              <span style={{ padding: '2px 10px', borderRadius: 'var(--radius)', fontSize: '0.75rem', fontWeight: 600, background: a.status === 'active' ? 'var(--status-positive-soft)' : 'var(--neutral-100)', color: a.status === 'active' ? 'var(--status-positive)' : 'var(--neutral-500)' }}>
                                {a.status}
                              </span>
                            </td>
                            <td style={{ padding: '8px' }}>{a.use_case_count ?? 0}</td>
                            <td style={{ padding: '8px', color: 'var(--neutral-500)' }}>{a.created_at ? new Date(a.created_at).toLocaleDateString() : '—'}</td>
                            <td style={{ padding: '8px', textAlign: 'right' }}>
                              {/* UX-58: every round row gets a direct
                                  "Review round" action — it opens the Use
                                  Cases area filtered to that round. Archive
                                  stays for active rounds with add rights,
                                  behind a divider (the divider is skipped
                                  when it is the only item). */}
                              {(() => {
                                const hasArchive = a.status === 'active' && canAddUseCase;
                                return (
                                  <RowActions
                                    ariaLabel={`Actions for round ${a.name}`}
                                    items={[
                                      { label: 'Review round', onClick: () => openUseCases(a.id), divider: hasArchive },
                                      ...(hasArchive ? [{
                                        label: 'Archive round',
                                        onClick: () => handleArchiveRound(a.id),
                                        disabled: roundsBusy,
                                      }] : []),
                                    ]}
                                  />
                                );
                              })()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table></div>
                  )}
                  {canAddUseCase && <details className="crm-disclosure" open={newAssessmentOpen} onToggle={event => setNewAssessmentOpen(event.currentTarget.open)} style={{ marginTop: '28px' }}>
                    <summary>Start a new assessment</summary>
                    <h3 style={{ fontSize: '1.1rem', margin: '0 0 4px 0' }}>Start a New Assessment</h3>
                    {templatesBlocked ? (
                      <p role="note" style={{ color: 'var(--neutral-500)', margin: '0 0 16px 0', fontSize: '0.9rem' }}>
                        Templates are AI use-case templates — generic rounds start blank
                      </p>
                    ) : (
                      <p style={{ color: 'var(--neutral-500)', margin: '0 0 16px 0', fontSize: '0.9rem' }}>
                        Pick an AI template to pre-fill the assessment — or start from a blank page if none fits.
                      </p>
                    )}
                    {newAssessmentMode === 'template' && !templatesBlocked ? (
                      <TemplatesPage
                        key={`assessment-tpl-${selectedCustomer.id}`}
                        customer={selectedCustomer}
                        onStartBlank={() => setNewAssessmentMode('blank')}
                        onCreated={async () => {
                          // The template flow now bootstraps departments + one
                          // draft use case per goal via the backend. Refresh the
                          // use cases, departments, and rounds to reflect it.
                          const [useCases, deptData] = await Promise.all([
                            api.getCustomerUseCases(selectedCustomer.name),
                            api.listDepartments(selectedCustomer.name),
                          ]);
                          setCustomerUseCases(useCases);
                          setDepartmentObjects(deptData.map((d: any) => ({ id: d.id, name: d.name, use_case_count: d.use_case_count || 0 })));
                          loadAssessments();
                        }}
                        onCancel={() => setNewAssessmentOpen(false)}
                      />
                    ) : (
                      <div>
                        <AssessmentForm
                          key={`assessment-form-${selectedCustomer.id}`}
                          initialCustomerName={selectedCustomer.name}
                          onSubmit={async (data) => {
                            // Create assessment with pre-selected customer
                            await api.create(data);
                            // Refresh use cases
                            const useCases = await api.getCustomerUseCases(selectedCustomer.name);
                            setCustomerUseCases(useCases);
                          }}
                          onCancel={() => setNewAssessmentOpen(false)}
                        />
                      </div>
                    )}
                  </details>}
                </div>
              </div>
            )}

            {area === 'bulk-score' && (
              <div>
                <h2 style={{ margin: '0 0 16px 0', fontSize: '1.3rem', color: 'var(--ink)' }}>
                  Bulk Score for {selectedCustomer.name}
                </h2>
                {/* F10: onBack KEEPS the customer (the old handler evicted
                    the selection → "Select a Customer") and refetches the
                    use cases so the fresh scores show in the Overview. */}
                <BulkScore
                  key={`bulk-score-${selectedCustomer.id}`}
                  onBack={() => {
                    setArea('assessments');
                    (async () => {
                      try {
                        const [useCases, deptData] = await Promise.all([
                          api.getCustomerUseCases(selectedCustomer.name),
                          api.listDepartments(selectedCustomer.name),
                        ]);
                        setCustomerUseCases(useCases);
                        setDepartmentObjects(deptData.map((d: any) => ({
                          id: d.id,
                          name: d.name,
                          use_case_count: d.use_case_count || 0,
                        })));
                      } catch { /* keep the last known state on refetch failure */ }
                    })();
                  }}
                  selectedCustomerId={selectedCustomer.id}
                  selectedCustomerName={selectedCustomer.name}
                  aiScoringBlockedRoundIds={genericRoundIds}
                />
              </div>
            )}

            {area === 'analytics' && (
              <div>
                <h2 style={{ margin: '0 0 16px 0', fontSize: '1.3rem', color: 'var(--ink)' }}>
                  Analytics for {selectedCustomer.name}
                </h2>
                {/* 1. Analytics Dashboard (department trend analysis) */}
                <AnalyticsDashboard
                  embedded
                  key={`analytics-dash-${selectedCustomer.id}`}
                  selectedCustomerId={selectedCustomer.id}
                  selectedCustomerName={selectedCustomer.name}
                  section="trends"
                />
                {/* 2. Department Summary */}
                <DeptComparison
                  embedded
                  key={`dept-summary-${selectedCustomer.id}`}
                  customerId={selectedCustomer.id}
                  section="summary"
                />
                {/* 3. Department Comparison */}
                <DeptComparison
                  embedded
                  key={`dept-comparison-${selectedCustomer.id}`}
                  customerId={selectedCustomer.id}
                  section="comparison"
                />
                {/* 4. Departmental Breakdown (use-case volume + avg readiness per department) */}
                <DeptComparison
                  embedded
                  key={`dept-breakdown-${selectedCustomer.id}`}
                  customerId={selectedCustomer.id}
                  section="breakdown"
                />
                {/* 5. Trend Predictions (AI model, 45/135/270-day horizons) */}
                <AnalyticsDashboard
                  embedded
                  key={`predictions-${selectedCustomer.id}`}
                  selectedCustomerId={selectedCustomer.id}
                  section="predictions"
                />
              </div>
            )}

            {area === 'business-impact' && (
              <BusinessImpact
                key={`biz-impact-${selectedCustomer.id}`}
                customer={selectedCustomer}
                embedded
              />
            )}

            {area === 'export' && selectedCustomer && (
              <CustomerExport
                customer={selectedCustomer}
                useCases={customerUseCases}
                onBack={() => setArea('assessments')}
              />
            )}

            {area === 'business-impact-forecasting' && selectedCustomer && (
              <CustomerProjections
                customerName={selectedCustomer.name}
                customerId={selectedCustomer.id}
                userRole={userRole}
              />
            )}

            {area === 'customer-knowledge' && selectedCustomer && (
              <CustomerKnowledgeBrowser
                allowWrite={workspaceActions?.capabilities.knowledge ?? false}
                key={selectedCustomer.id}
                customerId={selectedCustomer.id}
                onClose={() => setArea('intelligence-summary')}
              />
            )}

            {area === 'technology-inventory' && selectedCustomer && (
              <TechnologyInventory allowWrite={workspaceActions?.capabilities.technology ?? false} customerId={selectedCustomer.id} userRole={userRole} />
            )}

            {area === 'deep-ingest' && selectedCustomer && (
              // Backend gate: admin or sales manager, with edit rights ('technology' is the edit capability).
              <DeepIngestPanel key={`deep-ingest-${selectedCustomer.id}`} customerId={selectedCustomer.id}
                allowWrite={(getAuthIsAdmin() || getAuthSalesRole() === 'sales_manager') && (workspaceActions?.capabilities.technology ?? false)} />
            )}

            {area === 'sales-notes' && selectedCustomer && (
              <SalesNotes allowWrite={workspaceActions?.capabilities.note ?? false} key={selectedCustomer.id} customerId={selectedCustomer.id} userRole={userRole} />
            )}

            {area === 'contacts' && selectedCustomer && (
              <ContactsPanel key={`contact-${selectedCustomer.id}`} allowCreate={workspaceActions?.capabilities.contact ?? false} createRequest={quickCreate?.customer === selectedCustomer.id && quickCreate.target === 'contact' ? quickCreate.request : 0} customerId={selectedCustomer.id} userRole={userRole} />
            )}

            {area === 'activities' && selectedCustomer && (
              <ActivitiesPanel key={`activity-${selectedCustomer.id}`} allowCreate={workspaceActions?.capabilities.activity ?? false} createRequest={quickCreate?.customer === selectedCustomer.id && quickCreate.target === 'activity' ? quickCreate.request : 0} customerId={selectedCustomer.id} userRole={userRole} />
            )}

            {area === 'tasks' && selectedCustomer && (
              <TasksPanel key={`task-${selectedCustomer.id}`} allowCreate={workspaceActions?.capabilities.task ?? false} createRequest={quickCreate?.customer === selectedCustomer.id && quickCreate.target === 'task' ? quickCreate.request : 0}
                customerId={selectedCustomer.id}
                userRole={userRole}
                assignees={workspaceActions?.assignees ?? []}
                assigneeHints={[
                  selectedCustomer.primary_rep,
                  selectedCustomer.manager_name,
                  ...(selectedCustomer.inside_sales ?? []).map((u) => u.name),
                  ...(selectedCustomer.sales_ops ?? []).map((u) => u.name),
                ].filter((n): n is string => !!n)}
              />
            )}

            {area === 'account-brief' && selectedCustomer && (
              <AccountBriefPanel customerId={selectedCustomer.id} userRole={userRole} />
            )}

            {area === 'account-timeline' && selectedCustomer && (
              <AccountTimelinePanel
                customerId={selectedCustomer.id}
                onSelect={(module, id) => {
                  if (KIND_AREAS[module]) setArea(KIND_AREAS[module]);
                  else customerRecord.select(module, id);
                }}
              />
            )}

            {area === 'third-party-services' && selectedCustomer && (
              <ThirdPartyServices customerId={selectedCustomer.id} userRole={userRole} />
            )}

            {/* Sales workspace: Opportunities
                (the synthesis panel as a standalone Sales destination), Evaluations
                (persona-driven
                generation), and the Account Strategy placeholder for future
                planning functionality. */}
            {area === 'sales-deals' && selectedCustomer && (
              <DealsPanel refreshRequest={recordRefresh} onOpenDeal={id => customerRecord.select('deal', id)} onChanged={() => setRecordRefresh(value => value + 1)} editRecordId={quickCreate?.customer === selectedCustomer.id ? quickCreate.id : undefined} editRequest={quickCreate?.target === 'deal-edit' ? quickCreate.request : 0} key={`deal-${selectedCustomer.id}`} allowCreate={workspaceActions?.capabilities.deal ?? false} createRequest={quickCreate?.customer === selectedCustomer.id && quickCreate.target === 'deal' ? quickCreate.request : 0} customerId={selectedCustomer.id} userRole={userRole} />
            )}

            {area === 'sales-opportunities' && (
              <div>
                {/* UX audit #10: dropped the outer <h2> — the panel owns the
                    heading (incl. the live count). The duplicate rendered
                    "Opportunities & Attention" twice. */}
                <OpportunitiesPanel
                  customerId={selectedCustomer.id}
                  onExplore={() => setArea('sales-evaluations')}
                  userRole={userRole}
                  allowDeals={workspaceActions?.capabilities.deal ?? false}
                  onOpenDeal={id => customerRecord.select('deal', id)}
                />
                <CustomerRedHatOpportunities customerId={selectedCustomer.id} />
              </div>
            )}

            {area === 'sales-pipeline' && <CustomerPipeline customerName={selectedCustomer.name} customerId={selectedCustomer.id} allowDeals={workspaceActions?.capabilities.deal ?? false} onOpenDeal={id => customerRecord.select('deal', id)} />}
            {area === 'sales-vendor-intelligence' && <CustomerRvTools customerName={selectedCustomer.name} />}

            {area === 'sales-evaluations' && selectedCustomer && (
              <SalesEvaluation customerId={selectedCustomer.id} customerName={selectedCustomer.name} />
            )}

            {/* Account Strategy (H7): plan + evidence-derived suggestions +
                linked next actions + immutable snapshots. Suggestions are
                computed server-side and never applied automatically. */}
            {area === 'account-strategy' && selectedCustomer && (
              <AccountStrategyPanel customerId={selectedCustomer.id} userRole={userRole} />
            )}

            {area === 'team' && selectedCustomer && (
              <CustomerTeam
                customerName={selectedCustomer.name}
                customerId={selectedCustomer.id}
                userRole={userRole}
              />
            )}

            {area === 'departments' && selectedCustomer && (
              <DepartmentManager
                customerName={selectedCustomer.name}
                userRole={userRole}
                departments={departmentObjects}
                onDepartmentChange={() => loadCustomerAndDepartments(selectedCustomer.name)}
              />
            )}

            {area === 'detail' && detailLoading && <div role="status" aria-label="Loading use case"><Skeleton height={160} /></div>}
            {area === 'detail' && detailError && <div role="alert">{detailError} <button type="button" onClick={() => setArea('use-cases')}>Return to use cases</button></div>}
            {area === 'detail' && !detailLoading && selectedUseCase && selectedUseCase.id === detailId && selectedUseCase.customer_id === selectedCustomer.id && (!selectedCustomerName || selectedCustomer.name === selectedCustomerName) && (
              // (F6): the shared detail component — this
              // ~185-line inline copy (already diverged from Home's:
              // labels + navigation targets) is gone. The callbacks hand
              // the use case up to Home for cross-view navigation (F1
              // fix) and drive local state for edit/delete/score/back.
              <UseCaseDetail
                allowWrite={canAddUseCase}
                useCase={selectedUseCase}
                userRole={userRole}
                busy={scoreLoading}
                scoringUnavailableReason={isGenericRoundUseCase(selectedUseCase) ? AI_SCORING_REQUIRES_AI_ASSESSMENT : null}
                onEdit={(uc) => (onEditUseCase ? onEditUseCase(uc) : onNavigate('assessment-create'))}
                onDelete={canDeleteUseCase ? (target) => { if (!ucBusy) setDeleteUseCase(target); } : undefined}
                onScore={(uc) => handleScore(uc.id)}
                onOpenScoring={(uc) => (onOpenScoring ? onOpenScoring(uc) : onNavigate('scoring-dashboard'))}
                onOpenDrilldown={(uc) => (onOpenDrilldown ? onOpenDrilldown(uc) : onNavigate('scoring-drilldown'))}
                onOpenComments={(uc) => (onOpenComments ? onOpenComments(uc) : onNavigate('collab-comments'))}
                onScoresChanged={() => {
                  // UX-47: an approve applies the score server-side; re-fetch
                  // the scoped use-case list so the detail shows it (same
                  // loader contract as the area effect above).
                  if (!detailId || !selectedCustomer) return;
                  const customer = selectedCustomer;
                  void api.getCustomerUseCases(customer.name).then((items) => {
                    const found = items.find((item) => item.id === detailId && item.customer_id === customer.id);
                    if (found) setSelectedUseCase(found);
                  });
                }}
                onBack={() => { setSelectedUseCase(null); setArea('use-cases'); }}
                commentsLabel="Open Comments"
              />
            )}
            </Suspense>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
export default CustomerDashboard;
