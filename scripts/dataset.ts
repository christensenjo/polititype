// The dataset for Node scripts, assembled from data/*.json in the same order the server sends it.
import dimensions from '../data/dimensions.json';
import ideologies from '../data/ideologies.json';
import people from '../data/people.json';
import policies from '../data/policies.json';
import electorate from '../data/electorate.json';
import { buildDataset } from '../resources/js/data';
import type { RawDataset } from '../resources/js/data/types';

const { groups, ...sources } = electorate;
export const RAW = { dimensions, entities: [...ideologies, ...people, ...policies, ...groups], electorate: sources } as RawDataset;
export const DATASET = buildDataset(RAW);
export const { all: ALL, anchors: ANCHORS, byId: BY_ID, dimensions: DIMENSIONS } = DATASET;
