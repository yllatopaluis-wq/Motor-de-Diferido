import { useState } from 'react';
import { createManualAdjustment, fetchDiferidos } from '../api/diferidos';
import { DiferidosTable } from '../components/DiferidosTable';

export const AdjustmentPage = ({ onSuccessMessage, onErrorMessage }) => {
  const currentUser = JSON.parse(window.localStorage.getItem('auth_user') || 'null');
  const [search, setSearch] = useState({
    numero_comprobante: '',
    id: ''
  });
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [adjustmentLoading, setAdjustmentLoading] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null);
  const [form, setForm] = useState({
    fecha_proceso: '',
    monto_dia: '',
    motivo_ajuste: '',
    fecha_ajuste: ''
  });

  const handleSearchChange = (field, value) => {
    setSearch((current) => ({
      ...current,
      [field]: value
    }));
  };

  const handleFormChange = (field, value) => {
    setForm((current) => ({
      ...current,
      [field]: value
    }));
  };

  const executeSearch = async (event) => {
    event.preventDefault();
    setLoading(true);
    onErrorMessage('');
    onSuccessMessage('');

    try {
      const data = await fetchDiferidos({
        numero_comprobante: search.numero_comprobante || undefined,
        id: search.id || undefined,
        limit: 200,
        offset: 0
      });
      setResults(data.items || []);
    } catch (error) {
      onErrorMessage(error?.response?.data?.message || 'No se pudo buscar diferidos.');
    } finally {
      setLoading(false);
    }
  };

  const selectItem = (item) => {
    setSelectedItem(item);
    setForm({
      fecha_proceso: String(item.fecha_fin).slice(0, 10),
      monto_dia: '',
      motivo_ajuste: '',
      fecha_ajuste: new Date().toISOString().slice(0, 16)
    });
    onErrorMessage('');
    onSuccessMessage('');
  };

  const submitAdjustment = async (event) => {
    event.preventDefault();

    if (!selectedItem) {
      return;
    }

    setAdjustmentLoading(true);
    onErrorMessage('');
    onSuccessMessage('');

    try {
      await createManualAdjustment(selectedItem.id, {
        fecha_proceso: form.fecha_proceso,
        monto_dia: Number(form.monto_dia),
        motivo_ajuste: form.motivo_ajuste,
        fecha_ajuste: new Date(form.fecha_ajuste).toISOString()
      });

      onSuccessMessage(`Ajuste manual registrado para ${selectedItem.numero_comprobante}.`);
      setSelectedItem(null);
      setForm({
        fecha_proceso: '',
        monto_dia: '',
        motivo_ajuste: '',
        fecha_ajuste: ''
      });
      setResults([]);
      setSearch({
        numero_comprobante: '',
        id: ''
      });
    } catch (error) {
      onErrorMessage(error?.response?.data?.message || 'No se pudo registrar el ajuste manual.');
    } finally {
      setAdjustmentLoading(false);
    }
  };

  return (
    <>
      <section className="filters-card">
        <form className="search-grid" onSubmit={executeSearch}>
          <label>
            Documento
            <input
              value={search.numero_comprobante}
              onChange={(event) => handleSearchChange('numero_comprobante', event.target.value)}
              placeholder="F001-123"
            />
          </label>

          <label>
            Numero de diferido
            <input
              value={search.id}
              onChange={(event) => handleSearchChange('id', event.target.value)}
              placeholder="1"
            />
          </label>

          <button className="primary-button" type="submit" disabled={loading}>
            {loading ? 'Buscando...' : 'Buscar'}
          </button>
        </form>
      </section>

      <section className="content-stack">
        <DiferidosTable items={results} actionLabel="Seleccionar" onAction={selectItem} />
      </section>

      {selectedItem ? (
        <section className="adjustment-card">
          <div className="adjustment-header">
            <div>
              <h2>Formulario de ajuste</h2>
              <p>{selectedItem.numero_comprobante}</p>
            </div>
            <button className="secondary-button" onClick={() => setSelectedItem(null)}>
              Cerrar
            </button>
          </div>

          <form className="adjustment-form" onSubmit={submitAdjustment}>
            <label>
              Fecha del proceso
              <input
                type="date"
                value={form.fecha_proceso}
                min={String(selectedItem.fecha_inicio).slice(0, 10)}
                max={String(selectedItem.fecha_fin).slice(0, 10)}
                onChange={(event) => handleFormChange('fecha_proceso', event.target.value)}
                required
              />
            </label>

            <label>
              Monto del ajuste
              <input
                type="number"
                step="0.000001"
                value={form.monto_dia}
                onChange={(event) => handleFormChange('monto_dia', event.target.value)}
                required
              />
            </label>

            <label>
              Motivo del ajuste
              <input
                value={form.motivo_ajuste}
                onChange={(event) => handleFormChange('motivo_ajuste', event.target.value)}
                required
              />
            </label>

            <label>
              Usuario autenticado
              <input value={currentUser?.username || ''} disabled />
            </label>

            <label>
              Fecha del ajuste
              <input
                type="datetime-local"
                value={form.fecha_ajuste}
                onChange={(event) => handleFormChange('fecha_ajuste', event.target.value)}
                required
              />
            </label>

            <button className="primary-button" type="submit" disabled={adjustmentLoading}>
              {adjustmentLoading ? 'Guardando...' : 'Guardar ajuste'}
            </button>
          </form>
        </section>
      ) : null}
    </>
  );
};
