
package com.sospl.inventory.model;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.LocalDateTime;

import org.hibernate.annotations.Formula;

import com.sospl.inventory.model.common.BaseAuditEntity;

@Entity
@Table(name = "sos_fg_produced_t")
public class SosProductionOutput extends BaseAuditEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "fg_produced_id")
    private Long fgProducedId;

    @Column(name = "production_plan_id", nullable = false)
    private Long productionPlanId;

    @Column(name = "fg_lot_no", length = 150)
    private String fgLotNo;

    @Column(name = "production_lot_no", length = 100)
    private String productionLotNo;

    @Column(name = "production_date", nullable = false)
    private LocalDateTime productionDate;

    @Column(
        name = "produced_qty",
        precision = 15,
        scale = 3,
        nullable = false
    )
    private BigDecimal producedQty;

    @Column(name = "remarks", length = 500)
    private String remarks;
    
    @Formula("""
    	    (SELECT e.employee_name
    	     FROM sospl_employee_data e
    	     WHERE e.employee_id = created_by)
    	    """)
    	
	private String requestedByName;


    // Getters and Setters

    public Long getFgProducedId() {
        return fgProducedId;
    }

    public void setFgProducedId(Long fgProducedId) {
        this.fgProducedId = fgProducedId;
    }

    public Long getProductionPlanId() {
        return productionPlanId;
    }

    public void setProductionPlanId(Long productionPlanId) {
        this.productionPlanId = productionPlanId;
    }

    public String getFgLotNo() {
        return fgLotNo;
    }

    public void setFgLotNo(String fgLotNo) {
        this.fgLotNo = fgLotNo;
    }

    public String getProductionLotNo() {
        return productionLotNo;
    }

    public void setProductionLotNo(String productionLotNo) {
        this.productionLotNo = productionLotNo;
    }

    public LocalDateTime getProductionDate() {
        return productionDate;
    }

    public void setProductionDate(LocalDateTime productionDate) {
        this.productionDate = productionDate;
    }

    public BigDecimal getProducedQty() {
        return producedQty;
    }

    public void setProducedQty(BigDecimal producedQty) {
        this.producedQty = producedQty;
    }

    public String getRemarks() {
        return remarks;
    }

    public void setRemarks(String remarks) {
        this.remarks = remarks;
    }
}
