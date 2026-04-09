import { apiClient } from './client';

export const fetchDiferidos = async (filters) => {
  const response = await apiClient.get('/api/diferidos', { params: filters });
  return response.data;
};

export const exportDiferidos = async (filters) => {
  const response = await apiClient.get('/api/diferidos/export', {
    params: filters,
    responseType: 'blob'
  });
  return response.data;
};

export const fetchDiferidoDetalle = async (id) => {
  const response = await apiClient.get(`/api/diferidos/${id}/detalle`);
  return response.data;
};

export const enviarSap = async () => {
  const response = await apiClient.post('/api/enviar-sap');
  return response.data;
};

export const createManualAdjustment = async (id, payload) => {
  const response = await apiClient.post(`/api/diferidos/${id}/ajustes`, payload);
  return response.data;
};

export const login = async (payload) => {
  const response = await apiClient.post('/api/auth/login', payload);
  return response.data;
};

export const fetchCurrentUser = async () => {
  const response = await apiClient.get('/api/auth/me');
  return response.data;
};
