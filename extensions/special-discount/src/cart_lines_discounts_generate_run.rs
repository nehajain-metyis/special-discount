use super::schema;
use shopify_function::prelude::*;
use shopify_function::Result;
use shopify_function::prelude::JsonValue;

#[shopify_function]
fn cart_lines_discounts_generate_run(
    input: schema::cart_lines_discounts_generate_run::Input,
) -> Result<schema::CartLinesDiscountsGenerateRunResult> {
    
    let config: &JsonValue = match input.discount().metafield() {
        Some(metafield) => metafield.json_value(),
        None => return Ok(schema::CartLinesDiscountsGenerateRunResult { operations: vec![] }),
    };

    let (cap_amount, percent_off) = match config {
        JsonValue::Object(map) => {
            let cap_amount = match map.get("cap_amount") {
                Some(JsonValue::Number(n)) => *n,
                _ => 5000.0,
            };
            let percent_off = match map.get("percent_off") {
                Some(JsonValue::Number(n)) => *n,
                _ => 5.0,
            };
            (cap_amount, percent_off)
        }
        _ => (5000.0, 5.0),
    };

    // Check if the discount is for orders
    let has_order_discount_class = input
        .discount()
        .discount_classes()
        .contains(&schema::DiscountClass::Order);

    if !has_order_discount_class {
        return Ok(schema::CartLinesDiscountsGenerateRunResult { operations: vec![] });
    }

    // Calculate 5% of the order subtotal
    let subtotal = input.cart().cost().subtotal_amount().amount().0;
    let mut discount_amount = subtotal * percent_off / 100.0;

    let value = if discount_amount > cap_amount {
        discount_amount = cap_amount;
        schema::OrderDiscountCandidateValue::FixedAmount(schema::FixedAmount {
            amount: Decimal::from(discount_amount),
        })
    } else {
        schema::OrderDiscountCandidateValue::Percentage(schema::Percentage {
            value: Decimal::from(percent_off),
        })
    };

    let message = Some(format!("{:.0}% Off Upto {:.0}", percent_off, cap_amount));

    Ok(schema::CartLinesDiscountsGenerateRunResult {
        operations: vec![schema::CartOperation::OrderDiscountsAdd(
            schema::OrderDiscountsAddOperation {
                selection_strategy: schema::OrderDiscountSelectionStrategy::First,
                candidates: vec![schema::OrderDiscountCandidate {
                    targets: vec![schema::OrderDiscountCandidateTarget::OrderSubtotal(
                        schema::OrderSubtotalTarget {
                            excluded_cart_line_ids: vec![],
                        },
                    )],
                    message,
                    value,
                    conditions: None,
                    associated_discount_code: None,
                }],
            },
        )],
    })
}