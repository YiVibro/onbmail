import { Client } from "@elastic/elasticsearch";
import { env } from "./env";

export const es = new Client({ node: env.ELASTICSEARCH_URL });
export const EMAIL_INDEX = "emails";
