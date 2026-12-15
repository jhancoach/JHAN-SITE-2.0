import { GarenaCharacter } from '../../types';
import garenaData from './garenaCharacters.json';

export const GARENA_CHARACTERS: GarenaCharacter[] = garenaData as GarenaCharacter[];

export const GARENA_LAST_SYNC = '2026-12-15T15:30:00Z';
export const GARENA_OFFICIAL_URL = 'https://ff.garena.com/pt/chars/';
