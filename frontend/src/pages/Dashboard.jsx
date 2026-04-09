import { useEffect, useState } from 'react';
import { enviarSap, exportDiferidos, fetchDiferidos } from '../api/diferidos';
import { DiferidosTable } from '../components/DiferidosTable';
import { Filters } from '../components/Filters';

const initialFilters = {
  producto: '',
  mes: '',
  anio: ''
};

const formatCurrency = (value) =>
  new Intl.NumberFormat('es-PE', {
    style: 'currency',
    currency: 'PEN'
  }).format(Math.abs(Number(value || 0)) < 0.005 ? 0 : Number(value || 0));

export const Dashboard = ({ onErrorMessage, onSuccessMessage }) => {
  const currentUser = JSON.parse(window.localStorage.getItem('auth_user') || 'null');
  const canSendSap = currentUser?.role === 'ADMIN';
  const [filters, setFilters] = useState(initialFilters);
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({
    totalCount: 0,
    limit: 500,
    offset: 0
  });
  const [loading, setLoading] = useState(true);
  const [sapLoading, setSapLoading] = useState(false);
  const [exportLoading, setExportLoading] = useState(false);

  const loadItems = async () => {
    setLoading(true);
    onErrorMessage('');

    try {
      const data = await fetchDiferidos({
        producto: filters.producto || undefined,
        mes: filters.mes || undefined,
        anio: filters.anio || undefined,
        limit: pagination.limit,
        offset: pagination.offset
      });

      setItems(data.items || []);
      setPagination((current) => ({
        ...current,
        totalCount: Number(data.totalCount || 0),
        limit: Number(data.limit || current.limit),
        offset: Number(data.offset || current.offset)
      }));
      setTotals({
        totalAcumulado: Number(data.totalAcumulado || 0),
        totalSaldoPendiente: Number(data.totalSaldoPendiente || 0)
      });
    } catch (error) {
      onErrorMessage(error?.response?.data?.message || 'No se pudo cargar la bandeja de diferidos.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadItems();
  }, [pagination.offset, pagination.limit]);

  const handleFilterChange = (field, value) => {
    setFilters((current) => ({
      ...current,
      [field]: value
    }));
  };

  const handleRefresh = async () => {
    onSuccessMessage('');
    setPagination((current) => ({
      ...current,
      offset: 0
    }));
    await loadItems();
  };

  const handleSendSap = async () => {
    setSapLoading(true);
    onErrorMessage('');
    onSuccessMessage('');

    try {
      const result = await enviarSap();
      await loadItems();
      onSuccessMessage(
        `Envio SAP completado. Enviados: ${result.enviados || 0}. Errores: ${result.errores || 0}.`
      );
    } catch (error) {
      onErrorMessage(error?.response?.data?.message || 'No se pudo ejecutar el envio a SAP.');
    } finally {
      setSapLoading(false);
    }
  };

  const handleExport = async () => {
    setExportLoading(true);
    onErrorMessage('');
    onSuccessMessage('');

    try {
      const blob = await exportDiferidos({
        producto: filters.producto || undefined,
        mes: filters.mes || undefined,
        anio: filters.anio || undefined
      });

      const url = window.URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `diferidos-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.URL.revokeObjectURL(url);
      onSuccessMessage('Exportacion completada.');
    } catch (error) {
      onErrorMessage(error?.response?.data?.message || 'No se pudo exportar la consulta.');
    } finally {
      setExportLoading(false);
    }
  };

  const [totals, setTotals] = useState({
    totalAcumulado: 0,
    totalSaldoPendiente: 0
  });

  const totalAcumulado = totals.totalAcumulado;
  const totalSaldoPendiente = totals.totalSaldoPendiente;

  const totalPages = pagination.limit > 0
    ? Math.ceil(pagination.totalCount / pagination.limit)
    : 1;
  const currentPage = pagination.limit > 0
    ? Math.floor(pagination.offset / pagination.limit) + 1
    : 1;

  const handlePageChange = (direction) => {
    const nextPage = direction === 'next' ? currentPage + 1 : currentPage - 1;

    if (nextPage < 1 || nextPage > totalPages) {
      return;
    }

    setPagination((current) => ({
      ...current,
      offset: (nextPage - 1) * current.limit
    }));
  };

  return (
    <>
      <Filters
        filters={filters}
        onChange={handleFilterChange}
        onRefresh={handleRefresh}
        onSendSap={handleSendSap}
        onExport={handleExport}
        exportLoading={exportLoading}
        sapLoading={sapLoading}
        showSendSap={canSendSap}
      />

      <section className="summary-grid">
        <article className="summary-card">
          <span>Total acumulado</span>
          <strong>{formatCurrency(totalAcumulado)}</strong>
        </article>
        <article className="summary-card">
          <span>Total saldo pendiente</span>
          <strong>{formatCurrency(totalSaldoPendiente)}</strong>
        </article>
      </section>

      <section className="content-stack">
        {loading ? (
          <section className="table-card">Cargando registros...</section>
        ) : (
          <DiferidosTable items={items} />
        )}
      </section>

      <section className="filters-actions">
        <button
          className="secondary-button"
          onClick={() => handlePageChange('prev')}
          disabled={currentPage <= 1}
        >
          Anterior
        </button>
        <span className="pagination-copy">
          Pagina {currentPage} de {totalPages} ({pagination.totalCount} registros)
        </span>
        <button
          className="secondary-button"
          onClick={() => handlePageChange('next')}
          disabled={currentPage >= totalPages}
        >
          Siguiente
        </button>
      </section>
    </>
  );
};
