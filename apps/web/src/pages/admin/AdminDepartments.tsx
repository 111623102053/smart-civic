import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Building2, FolderTree, Pencil, Plus, Trash2, Users, Wrench } from 'lucide-react';
import { toast } from 'sonner';
import { apiErrorMessage, catalogApi } from '../../lib/api';
import type { Category, Department } from '../../lib/types';
import { PageHeader } from '../../components/PageHeader';
import { CategoryIcon } from '../../components/CategoryIcon';
import { Button } from '../../components/ui/button';
import { Input, Label, Select, Textarea } from '../../components/ui/input';
import { Modal, ConfirmDialog } from '../../components/ui/modal';
import { EmptyState, Skeleton, Tabs } from '../../components/ui/feedback';

interface DepartmentForm {
  code: string;
  name: string;
  nameTa: string;
  description: string;
  contactEmail: string;
  contactPhone: string;
  active: boolean;
}

interface CategoryForm {
  code: string;
  name: string;
  nameTa: string;
  description: string;
  icon: string;
  slaHours: string;
  departmentId: string;
  active: boolean;
}

const emptyDepartment: DepartmentForm = {
  code: '',
  name: '',
  nameTa: '',
  description: '',
  contactEmail: '',
  contactPhone: '',
  active: true,
};

const emptyCategory: CategoryForm = {
  code: '',
  name: '',
  nameTa: '',
  description: '',
  icon: '📍',
  slaHours: '48',
  departmentId: '',
  active: true,
};

export default function AdminDepartmentsPage() {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'departments' | 'categories'>('departments');
  const [deptForm, setDeptForm] = useState<DepartmentForm>(emptyDepartment);
  const [deptEditing, setDeptEditing] = useState<Department | null>(null);
  const [deptOpen, setDeptOpen] = useState(false);
  const [catForm, setCatForm] = useState<CategoryForm>(emptyCategory);
  const [catEditing, setCatEditing] = useState<Category | null>(null);
  const [catOpen, setCatOpen] = useState(false);
  const [toDelete, setToDelete] = useState<{ type: 'department' | 'category'; id: string; name: string } | null>(null);

  const { data: departments = [], isLoading: loadingDepartments } = useQuery({
    queryKey: ['departments', 'admin'],
    queryFn: () => catalogApi.departments(true),
  });
  const { data: categories = [], isLoading: loadingCategories } = useQuery({
    queryKey: ['categories', 'admin'],
    queryFn: () => catalogApi.categories(true),
  });

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['departments'] });
    void queryClient.invalidateQueries({ queryKey: ['categories'] });
  };

  const saveDepartment = useMutation({
    mutationFn: () => {
      const payload = {
        ...deptForm,
        description: deptForm.description || undefined,
        contactEmail: deptForm.contactEmail || undefined,
        contactPhone: deptForm.contactPhone || undefined,
      };
      return deptEditing
        ? catalogApi.updateDepartment(deptEditing.id, payload)
        : catalogApi.createDepartment(payload);
    },
    onSuccess: () => {
      toast.success(t('common.save'));
      refresh();
      setDeptOpen(false);
    },
    onError: (error) => toast.error(apiErrorMessage(error, t('common.somethingWrong'))),
  });

  const saveCategory = useMutation({
    mutationFn: () => {
      const payload = {
        code: catForm.code,
        name: catForm.name,
        nameTa: catForm.nameTa,
        description: catForm.description || undefined,
        icon: catForm.icon || undefined,
        slaHours: Number(catForm.slaHours) || 48,
        departmentId: catForm.departmentId,
        active: catForm.active,
      };
      return catEditing
        ? catalogApi.updateCategory(catEditing.id, payload)
        : catalogApi.createCategory(payload);
    },
    onSuccess: () => {
      toast.success(t('common.save'));
      refresh();
      setCatOpen(false);
    },
    onError: (error) => toast.error(apiErrorMessage(error, t('common.somethingWrong'))),
  });

  const remove = useMutation({
    mutationFn: () => {
      if (!toDelete) return Promise.resolve(null);
      return toDelete.type === 'department'
        ? catalogApi.deleteDepartment(toDelete.id)
        : catalogApi.deleteCategory(toDelete.id);
    },
    onSuccess: () => {
      toast.success(t('common.save'));
      refresh();
      setToDelete(null);
    },
    onError: (error) => toast.error(apiErrorMessage(error, t('common.somethingWrong'))),
  });

  const openDepartment = (department?: Department) => {
    setDeptEditing(department || null);
    setDeptForm(
      department
        ? {
            code: department.code,
            name: department.name,
            nameTa: department.nameTa,
            description: department.description || '',
            contactEmail: department.contactEmail || '',
            contactPhone: department.contactPhone || '',
            active: department.active !== false,
          }
        : emptyDepartment,
    );
    setDeptOpen(true);
  };

  const openCategory = (category?: Category) => {
    setCatEditing(category || null);
    setCatForm(
      category
        ? {
            code: category.code,
            name: category.name,
            nameTa: category.nameTa,
            description: '',
            icon: category.icon || '📍',
            slaHours: String(category.slaHours || 48),
            departmentId: category.departmentId,
            active: category.active !== false,
          }
        : { ...emptyCategory, departmentId: departments[0]?.id || '' },
    );
    setCatOpen(true);
  };

  const departmentName = (category: Category) => {
    const department = category.department || departments.find((item) => item.id === category.departmentId);
    if (!department) return '—';
    return i18n.language === 'ta' ? department.nameTa : department.name;
  };

  return (
    <div>
      <PageHeader
        title={t('admin.departmentsTitle')}
        subtitle={t('admin.departmentsSubtitle')}
        actions={
          <Button onClick={() => (tab === 'departments' ? openDepartment() : openCategory())} disabled={tab === 'categories' && departments.length === 0}>
            <Plus className="h-4 w-4" /> {tab === 'departments' ? t('admin.addDepartment') : t('admin.categories')}
          </Button>
        }
      />

      <div className="mt-4">
        <Tabs
          value={tab}
          onChange={(value) => setTab(value as 'departments' | 'categories')}
          tabs={[
            { value: 'departments', label: t('nav.departments'), count: departments.length },
            { value: 'categories', label: t('admin.categories'), count: categories.length },
          ]}
        />
      </div>

      {tab === 'departments' && (
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {loadingDepartments && Array.from({ length: 6 }).map((_, index) => <Skeleton key={index} className="h-44 w-full rounded-2xl" />)}
          {departments.map((department) => (
            <div key={department.id} className="surface flex flex-col p-5">
              <div className="flex items-start justify-between gap-2">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-civic-50 text-civic-700">
                  <Building2 className="h-5 w-5" />
                </span>
                <div className="flex gap-1">
                  <Button size="icon-sm" variant="ghost" onClick={() => openDepartment(department)} aria-label={t('common.edit')}>
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    className="text-rose-600"
                    onClick={() => setToDelete({ type: 'department', id: department.id, name: department.name })}
                    aria-label={t('common.delete', { defaultValue: 'Delete' })}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
              <h3 className="mt-3 font-bold leading-tight">{department.name}</h3>
              <p className="text-xs text-muted-foreground">{department.nameTa}</p>
              <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">{department.description || department.code}</p>
              <div className="mt-3 flex flex-wrap gap-1.5 text-[10px]">
                <span className="chip bg-muted text-foreground/70">
                  <Users className="h-3 w-3" /> {department._count?.users ?? 0} {t('admin.staffCount')}
                </span>
                <span className="chip bg-muted text-foreground/70">
                  <FolderTree className="h-3 w-3" /> {department._count?.categories ?? 0} {t('admin.categoriesCount')}
                </span>
                {!department.active && <span className="chip bg-rose-50 text-rose-700">Inactive</span>}
              </div>
              <p className="mt-auto pt-3 text-[10px] text-muted-foreground/70">
                {department.contactEmail || department.contactPhone || department.code}
              </p>
            </div>
          ))}
          {!loadingDepartments && departments.length === 0 && (
            <EmptyState className="sm:col-span-2 xl:col-span-3" icon={<Building2 className="h-6 w-6" />} title={t('common.noData')} />
          )}
        </div>
      )}

      {tab === 'categories' && (
        <div className="mt-4 overflow-hidden rounded-2xl border border-border/70 bg-white">
          <div className="hidden grid-cols-[1.5fr_1fr_0.7fr_0.7fr_auto] gap-3 border-b border-border/70 bg-muted/40 px-4 py-2.5 text-[10px] font-bold uppercase tracking-wide text-muted-foreground lg:grid">
            <span>{t('common.category')}</span>
            <span>{t('common.department')}</span>
            <span>{t('admin.slaHours')}</span>
            <span>{t('common.status')}</span>
            <span className="text-right">{t('common.actions')}</span>
          </div>
          {loadingCategories && (
            <div className="space-y-2 p-3">
              {Array.from({ length: 6 }).map((_, index) => <Skeleton key={index} className="h-14 w-full" />)}
            </div>
          )}
          {categories.map((category) => (
            <div key={category.id} className="grid gap-3 border-b border-border/50 px-4 py-3 last:border-0 lg:grid-cols-[1.5fr_1fr_0.7fr_0.7fr_auto] lg:items-center">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-civic-50 text-civic-700">
                  <CategoryIcon name={category.icon} className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{i18n.language === 'ta' ? category.nameTa : category.name}</p>
                  <p className="truncate text-[10px] text-muted-foreground">{category.code}</p>
                </div>
              </div>
              <p className="truncate text-xs text-muted-foreground">{departmentName(category)}</p>
              <p className="text-xs text-muted-foreground">{category.slaHours}h</p>
              <div>
                <span className={`chip ${category.active ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
                  {category.active ? t('admin.active') : t('admin.suspended')}
                </span>
              </div>
              <div className="flex justify-end gap-1">
                <Button size="icon-sm" variant="ghost" onClick={() => openCategory(category)} aria-label={t('common.edit')}>
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
                <Button size="icon-sm" variant="ghost" className="text-rose-600" onClick={() => setToDelete({ type: 'category', id: category.id, name: category.name })}>
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ))}
          {!loadingCategories && categories.length === 0 && (
            <EmptyState className="border-0" icon={<FolderTree className="h-6 w-6" />} title={t('common.noData')} />
          )}
        </div>
      )}

      <Modal
        open={deptOpen}
        onClose={() => setDeptOpen(false)}
        title={deptEditing ? t('admin.editDepartment') : t('admin.addDepartment')}
        footer={
          <>
            <Button variant="outline" onClick={() => setDeptOpen(false)}>{t('common.cancel')}</Button>
            <Button
              onClick={() => saveDepartment.mutate()}
              loading={saveDepartment.isPending}
              disabled={!deptForm.code.trim() || !deptForm.name.trim() || !deptForm.nameTa.trim()}
            >
              {t('common.save')}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>{t('common.name')}</Label>
              <Input value={deptForm.name} onChange={(event) => setDeptForm({ ...deptForm, name: event.target.value })} placeholder="Roads & Infrastructure" />
            </div>
            <div>
              <Label>{t('common.tamil')}</Label>
              <Input value={deptForm.nameTa} onChange={(event) => setDeptForm({ ...deptForm, nameTa: event.target.value })} placeholder="சாலைகள் மற்றும் உள்கட்டமைப்பு" />
            </div>
          </div>
          <div>
            <Label>Code</Label>
            <Input value={deptForm.code} onChange={(event) => setDeptForm({ ...deptForm, code: event.target.value.toUpperCase() })} placeholder="ROADS" />
          </div>
          <div>
            <Label>{t('admin.description')}</Label>
            <Textarea rows={2} value={deptForm.description} onChange={(event) => setDeptForm({ ...deptForm, description: event.target.value })} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>{t('admin.contactEmail')}</Label>
              <Input type="email" value={deptForm.contactEmail} onChange={(event) => setDeptForm({ ...deptForm, contactEmail: event.target.value })} />
            </div>
            <div>
              <Label>{t('admin.contactPhone')}</Label>
              <Input value={deptForm.contactPhone} onChange={(event) => setDeptForm({ ...deptForm, contactPhone: event.target.value })} />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={deptForm.active}
              onChange={(event) => setDeptForm({ ...deptForm, active: event.target.checked })}
              className="h-4 w-4 rounded border-border text-civic-600"
            />
            {t('admin.active')}
          </label>
        </div>
      </Modal>

      <Modal
        open={catOpen}
        onClose={() => setCatOpen(false)}
        title={catEditing ? t('admin.categories') : t('admin.categories')}
        footer={
          <>
            <Button variant="outline" onClick={() => setCatOpen(false)}>{t('common.cancel')}</Button>
            <Button
              onClick={() => saveCategory.mutate()}
              loading={saveCategory.isPending}
              disabled={!catForm.code.trim() || !catForm.name.trim() || !catForm.nameTa.trim() || !catForm.departmentId}
            >
              {t('common.save')}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>{t('common.name')}</Label>
              <Input value={catForm.name} onChange={(event) => setCatForm({ ...catForm, name: event.target.value })} placeholder="Pothole" />
            </div>
            <div>
              <Label>{t('common.tamil')}</Label>
              <Input value={catForm.nameTa} onChange={(event) => setCatForm({ ...catForm, nameTa: event.target.value })} placeholder="சாலைக் குழி" />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Code</Label>
              <Input value={catForm.code} onChange={(event) => setCatForm({ ...catForm, code: event.target.value.toLowerCase().replace(/\s+/g, '-') })} placeholder="road-damage" />
            </div>
            <div>
              <Label>Icon</Label>
              <Input value={catForm.icon} onChange={(event) => setCatForm({ ...catForm, icon: event.target.value })} placeholder="🛣️" />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>{t('common.department')}</Label>
              <Select value={catForm.departmentId} onChange={(event) => setCatForm({ ...catForm, departmentId: event.target.value })}>
                <option value="">{t('auth.selectDepartment')}</option>
                {departments.map((department) => (
                  <option key={department.id} value={department.id}>
                    {department.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>{t('admin.slaHours')}</Label>
              <Input type="number" min={1} value={catForm.slaHours} onChange={(event) => setCatForm({ ...catForm, slaHours: event.target.value })} />
            </div>
          </div>
          <div>
            <Label>{t('admin.description')}</Label>
            <Textarea rows={2} value={catForm.description} onChange={(event) => setCatForm({ ...catForm, description: event.target.value })} />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={catForm.active}
              onChange={(event) => setCatForm({ ...catForm, active: event.target.checked })}
              className="h-4 w-4 rounded border-border text-civic-600"
            />
            {t('admin.active')}
          </label>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        onConfirm={() => remove.mutate()}
        title={toDelete?.name || ''}
        description="Deactivating or deleting a catalog entry may affect existing complaints. This action is recorded in the audit log."
        confirmLabel={t('common.delete', { defaultValue: 'Delete' })}
        loading={remove.isPending}
        destructive
      />
    </div>
  );
}
