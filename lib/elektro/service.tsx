import elektroResult from "@/lib/elektro/api/fragments";
import { createGraphQLServiceBuilder } from "../arkitekt/builders/graphQlServiceBuidler";
import { ServiceDefinition } from "../arkitekt/provider";

export const elektroServiceDefinition: ServiceDefinition = {
  builder: createGraphQLServiceBuilder(elektroResult.possibleTypes),

  name: "Elektro",
  description: "Elektro holds the organization's recordings, neuron models and simulations.",
  key: "elektro",
  service: "live.arkitekt.elektro",
  optional: true,
};
