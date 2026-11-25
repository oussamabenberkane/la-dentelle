import "server-only";
import { requireCustomer, type CustomerViewer } from "../auth/dal";
import { isAuthError } from "../auth/errors";

/**
 * The signed-in customer, or null for a guest. DB-validated (not the cached display `getViewer`),
 * because the result decides ownership of an order and access to promo codes.
 */
export async function optionalCustomer(): Promise<CustomerViewer | null> {
  try {
    return await requireCustomer();
  } catch (error) {
    if (isAuthError(error) && error.code === "UNAUTHENTICATED") return null;
    throw error;
  }
}
