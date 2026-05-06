export interface PlantDiagnosis {
  id: string;
  image: string;
  timestamp: number;
  isHealthy: boolean;
  healthPercentage: number;
  diseaseName?: string;
  recommendations: string;
  analysisRaw: string;
}

export interface CareTask {
  id: string;
  title: string;
  date: string;
  completed: boolean;
  type: 'watering' | 'fertilizing' | 'pruning' | 'other';
}

export interface DiseaseInfo {
  name: string;
  symptoms: string;
  treatment: string;
  prevention: string;
}
