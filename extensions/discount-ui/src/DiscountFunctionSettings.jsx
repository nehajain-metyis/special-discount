import {
  reactExtension,
  useApi,
  BlockStack,
  FunctionSettings,
  Section,
  NumberField,
  Heading,
} from "@shopify/ui-extensions-react/admin";
import { useState, useMemo, useEffect } from "react";

const TARGET = "admin.discount-details.function-settings.render";
const METAFIELD_NAMESPACE = "$app:special-discount";
const METAFIELD_KEY = "function-configuration";

export default reactExtension(TARGET, async (api) => {
  // Ensure the metafield definition exists
  const existingDefinition = await getMetafieldDefinition(api.query);
  if (!existingDefinition) {
    const metafieldDefinition = await createMetafieldDefinition(api.query);
    if (!metafieldDefinition) {
      throw new Error("Failed to create metafield definition");
    }
  }
  return <DiscountSettingsApp />;
});

function DiscountSettingsApp() {
  const { data, applyMetafieldChange } = useApi(TARGET);

  // Parse existing metafield value or use defaults
  const config = useMemo(() => {
    try {
      return JSON.parse(
        data?.metafields.find(
          (m) => m.key === METAFIELD_KEY
        )?.value || "{}"
      );
    } catch {
      return {};
    }
  }, [data?.metafields]);

  const [percent, setPercent] = useState(config.percent_off ?? 5);
  const [cap, setCap] = useState(config.cap_amount ?? 5000);

  // Sync state with metafield changes (after save or reload)
  useEffect(() => {
    setPercent(config.percent_off ?? 5);
    setCap(config.cap_amount ?? 5000);
  }, [config.percent_off, config.cap_amount]);

  async function handleSave() {
    await applyMetafieldChange({
      type: "updateMetafield",
      namespace: METAFIELD_NAMESPACE,
      key: METAFIELD_KEY,
      value: JSON.stringify({
        percent_off: percent,
        cap_amount: cap,
      }),
      valueType: "json",
    });
    // No need to manually update state here; useEffect will sync it after save
  }

  return (
    <FunctionSettings onSave={handleSave}>
      <Heading>Discount Settings</Heading>
      <Section>
        <BlockStack gap="400">
          <NumberField
            label="Percent Off"
            value={percent}
            onChange={v => setPercent(Number(v))}
            min={1}
            max={100}
            required
          />
          <NumberField
            label="Cap Amount"
            value={cap}
            onChange={v => setCap(Number(v))}
            min={1}
            required
          />
        </BlockStack>
      </Section>
    </FunctionSettings>
  );
}

// Helpers to ensure metafield definition exists
async function getMetafieldDefinition(adminApiQuery) {
  const query = `#graphql
    query GetMetafieldDefinition {
      metafieldDefinitions(first: 1, ownerType: DISCOUNT, namespace: "${METAFIELD_NAMESPACE}", key: "${METAFIELD_KEY}") {
        nodes { id }
      }
    }
  `;
  const result = await adminApiQuery(query);
  return result?.data?.metafieldDefinitions?.nodes[0];
}

async function createMetafieldDefinition(adminApiQuery) {
  const definition = {
    access: { admin: "MERCHANT_READ_WRITE" },
    key: METAFIELD_KEY,
    name: "Discount Configuration",
    namespace: METAFIELD_NAMESPACE,
    ownerType: "DISCOUNT",
    type: "json",
  };
  const query = `#graphql
    mutation CreateMetafieldDefinition($definition: MetafieldDefinitionInput!) {
      metafieldDefinitionCreate(definition: $definition) {
        createdDefinition { id }
      }
    }
  `;
  const variables = { definition };
  const result = await adminApiQuery(query, { variables });
  return result?.data?.metafieldDefinitionCreate?.createdDefinition;
}