import { SapService } from '../services/sapService.js';

const sapService = new SapService();

export const enviarSap = async (req, res, next) => {
  try {
    const result = await sapService.sendPending();
    res.json(result);
  } catch (error) {
    next(error);
  }
};
